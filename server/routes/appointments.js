import { Router } from 'express';
import { queryAll, queryOne, execute } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { getCurrentBcvRate } from './bcv.js';

const router = Router();

function timeToMinutes(hhmm) {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function minutesToTime(totalMin) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

async function enrichAppointments(rows) {
  return Promise.all(
    rows.map(async (row) => ({
      ...row,
      services: await queryAll(
        'SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = $1',
        [row.id]
      )
    }))
  );
}

// List appointments (stylist only sees their own; admin & reception see all)
router.get('/', requireAuth, async (req, res) => {
  const { date, from, to, stylist_id, status } = req.query;

  const conditions = [];
  const params = [];

  if (req.user.role === 'stylist') {
    params.push(req.user.id);
    conditions.push(`a.stylist_id = $${params.length}`);
  } else if (stylist_id) {
    params.push(Number(stylist_id));
    conditions.push(`a.stylist_id = $${params.length}`);
  }

  if (date) {
    params.push(date);
    conditions.push(`a.date = $${params.length}`);
  } else {
    if (from) {
      params.push(from);
      conditions.push(`a.date >= $${params.length}`);
    }
    if (to) {
      params.push(to);
      conditions.push(`a.date <= $${params.length}`);
    }
  }

  if (status) {
    params.push(status);
    conditions.push(`a.status = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await queryAll(
    `SELECT a.*,
            c.name AS client_name, c.phone AS client_phone, c.doc_id AS client_doc, c.notes AS client_notes,
            u.name AS stylist_name, u.color AS stylist_color,
            inv.id AS invoice_id, inv.invoice_number, inv.status AS invoice_status
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN users u ON u.id = a.stylist_id
     LEFT JOIN invoices inv ON inv.appointment_id = a.id AND COALESCE(inv.status, 'paid') != 'cancelled'
     ${where}
     ORDER BY a.date ASC, a.start_time ASC`,
    params
  );

  res.json({ appointments: await enrichAppointments(rows) });
});

// Admin consolidation summary
router.get('/consolidation', requireAuth, requireRoles('admin'), async (req, res) => {
  const { from, to, stylist_id, status } = req.query;
  const conditions = [];
  const params = [];

  if (from) {
    params.push(from);
    conditions.push(`a.date >= $${params.length}`);
  }
  if (to) {
    params.push(to);
    conditions.push(`a.date <= $${params.length}`);
  }
  if (stylist_id) {
    params.push(Number(stylist_id));
    conditions.push(`a.stylist_id = $${params.length}`);
  }
  if (status) {
    params.push(status);
    conditions.push(`a.status = $${params.length}`);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = await queryAll(
    `SELECT a.*,
            c.name AS client_name, c.phone AS client_phone,
            u.name AS stylist_name, u.color AS stylist_color
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN users u ON u.id = a.stylist_id
     ${where}
     ORDER BY a.date DESC, a.start_time DESC`,
    params
  );

  const appointments = await enrichAppointments(rows);

  const activeAppts = appointments.filter((a) => a.status !== 'cancelled');
  const completedAppts = appointments.filter((a) => a.status === 'completed');
  const paidAppts = appointments.filter((a) => a.paid === 1 && a.status !== 'cancelled');

  const totalRevenueUsd = paidAppts.reduce((sum, a) => sum + Number(a.total_usd || 0), 0);
  const totalRevenueVes = paidAppts.reduce((sum, a) => sum + Number(a.total_ves || 0), 0);
  const estimatedUsd = activeAppts.reduce((sum, a) => sum + Number(a.total_usd || 0), 0);

  const byStylistMap = new Map();
  for (const a of activeAppts) {
    if (!byStylistMap.has(a.stylist_id)) {
      byStylistMap.set(a.stylist_id, {
        stylist_id: a.stylist_id,
        stylist_name: a.stylist_name,
        stylist_color: a.stylist_color,
        total_appointments: 0,
        completed_appointments: 0,
        paid_usd: 0,
        paid_ves: 0
      });
    }
    const entry = byStylistMap.get(a.stylist_id);
    entry.total_appointments += 1;
    if (a.status === 'completed') entry.completed_appointments += 1;
    if (a.paid === 1) {
      entry.paid_usd += Number(a.total_usd || 0);
      entry.paid_ves += Number(a.total_ves || 0);
    }
  }

  res.json({
    summary: {
      total_appointments: appointments.length,
      active_appointments: activeAppts.length,
      completed_appointments: completedAppts.length,
      cancelled_appointments: appointments.filter((a) => a.status === 'cancelled').length,
      paid_count: paidAppts.length,
      revenue_usd: Number(totalRevenueUsd.toFixed(2)),
      revenue_ves: Number(totalRevenueVes.toFixed(2)),
      estimated_usd: Number(estimatedUsd.toFixed(2))
    },
    byStylist: Array.from(byStylistMap.values()),
    appointments
  });
});

// Create appointment (Admin or Reception)
router.post('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const {
    client_id,
    stylist_id,
    date,
    start_time,
    service_ids = [],
    booking_source = 'Llamada telefónica',
    notes = '',
    status = 'confirmed'
  } = req.body || {};

  if (!client_id || !stylist_id || !date || !start_time || !Array.isArray(service_ids) || service_ids.length === 0) {
    return res.status(400).json({ error: 'Cliente, peluquero, fecha, hora y al menos un servicio son obligatorios.' });
  }

  const startMin = timeToMinutes(start_time);
  if (startMin < 9 * 60 || startMin >= 20 * 60) {
    return res.status(400).json({ error: 'El horario de atención es de 09:00 am a 08:00 pm (hora de Venezuela).' });
  }

  const selectedServices = await queryAll(
    'SELECT * FROM services WHERE id = ANY($1::int[]) AND active = 1',
    [service_ids.map(Number)]
  );
  if (selectedServices.length === 0) {
    return res.status(400).json({ error: 'Selecciona al menos un servicio válido.' });
  }

  const totalDuration = selectedServices.reduce((s, item) => s + Number(item.duration_min), 0);
  const totalUsd = selectedServices.reduce((s, item) => s + Number(item.price_usd), 0);
  const endMin = startMin + totalDuration;

  if (endMin > 20 * 60 + 30) {
    return res.status(400).json({ error: 'La cita excede el horario de cierre (08:00 pm).' });
  }

  const end_time = minutesToTime(endMin);

  const conflict = await queryOne(
    `SELECT a.id, a.start_time, a.end_time, c.name AS client_name
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     WHERE a.stylist_id = $1
       AND a.date = $2
       AND a.status != 'cancelled'
       AND (a.start_time < $3 AND a.end_time > $4)`,
    [Number(stylist_id), date, end_time, start_time]
  );

  if (conflict) {
    return res.status(409).json({
      error: `El peluquero ya tiene una cita con ${conflict.client_name} de ${conflict.start_time} a ${conflict.end_time}.`
    });
  }

  const bcvInfo = await getCurrentBcvRate();
  const totalVes = Number((totalUsd * bcvInfo.rate).toFixed(2));

  const inserted = await queryOne(
    `INSERT INTO appointments (client_id, stylist_id, created_by, date, start_time, end_time, status, total_usd, bcv_rate, total_ves, booking_source, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
     RETURNING id`,
    [
      Number(client_id),
      Number(stylist_id),
      req.user.id,
      date,
      start_time,
      end_time,
      status,
      Number(totalUsd.toFixed(2)),
      bcvInfo.rate,
      totalVes,
      String(booking_source || 'Llamada telefónica').trim(),
      notes.trim()
    ]
  );

  const apptId = inserted.id;
  for (const svc of selectedServices) {
    await execute(
      `INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
       VALUES ($1, $2, $3, $4, $5)`,
      [apptId, svc.id, svc.name, svc.price_usd, svc.duration_min]
    );
  }

  const created = await queryOne(
    `SELECT a.*, c.name AS client_name, c.phone AS client_phone, u.name AS stylist_name, u.color AS stylist_color
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN users u ON u.id = a.stylist_id
     WHERE a.id = $1`,
    [apptId]
  );

  res.status(201).json({ appointment: (await enrichAppointments([created]))[0] });
});

// Full edit / reschedule appointment (Admin or Reception)
router.put('/:id', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM appointments WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Cita no encontrada.' });
  }

  const {
    client_id = existing.client_id,
    stylist_id = existing.stylist_id,
    date = existing.date,
    start_time = existing.start_time,
    service_ids,
    booking_source = existing.booking_source,
    notes = existing.notes
  } = req.body || {};

  const startMin = timeToMinutes(start_time);
  if (startMin < 9 * 60 || startMin >= 20 * 60) {
    return res.status(400).json({ error: 'El horario de atención es de 09:00 am a 08:00 pm (hora de Venezuela).' });
  }

  let selectedServices;
  if (Array.isArray(service_ids) && service_ids.length > 0) {
    selectedServices = await queryAll(
      'SELECT * FROM services WHERE id = ANY($1::int[]) AND active = 1',
      [service_ids.map(Number)]
    );
  } else {
    selectedServices = await queryAll(
      'SELECT service_id AS id, service_name AS name, price_usd, duration_min FROM appointment_services WHERE appointment_id = $1',
      [id]
    );
  }

  if (selectedServices.length === 0) {
    return res.status(400).json({ error: 'Selecciona al menos un servicio válido.' });
  }

  const totalDuration = selectedServices.reduce((s, item) => s + Number(item.duration_min), 0);
  const totalUsd = selectedServices.reduce((s, item) => s + Number(item.price_usd), 0);
  const endMin = startMin + totalDuration;

  if (endMin > 20 * 60 + 30) {
    return res.status(400).json({ error: 'La cita excede el horario de cierre (08:00 pm).' });
  }

  const end_time = minutesToTime(endMin);

  const conflict = await queryOne(
    `SELECT a.id, a.start_time, a.end_time, c.name AS client_name
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     WHERE a.stylist_id = $1
       AND a.date = $2
       AND a.id != $3
       AND a.status != 'cancelled'
       AND (a.start_time < $4 AND a.end_time > $5)`,
    [Number(stylist_id), date, id, end_time, start_time]
  );

  if (conflict) {
    return res.status(409).json({
      error: `El peluquero ya tiene una cita con ${conflict.client_name} de ${conflict.start_time} a ${conflict.end_time}.`
    });
  }

  const bcvInfo = await getCurrentBcvRate();
  const totalVes = Number((totalUsd * bcvInfo.rate).toFixed(2));

  await execute(
    `UPDATE appointments
     SET client_id = $1, stylist_id = $2, date = $3, start_time = $4, end_time = $5,
         total_usd = $6, bcv_rate = $7, total_ves = $8, booking_source = $9, notes = $10
     WHERE id = $11`,
    [
      Number(client_id),
      Number(stylist_id),
      date,
      start_time,
      end_time,
      Number(totalUsd.toFixed(2)),
      bcvInfo.rate,
      totalVes,
      String(booking_source || 'Llamada telefónica').trim(),
      String(notes || '').trim(),
      id
    ]
  );

  if (Array.isArray(service_ids) && service_ids.length > 0) {
    await execute('DELETE FROM appointment_services WHERE appointment_id = $1', [id]);
    for (const svc of selectedServices) {
      await execute(
        `INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
         VALUES ($1, $2, $3, $4, $5)`,
        [id, svc.id, svc.name, svc.price_usd, svc.duration_min]
      );
    }
  }

  const updated = await queryOne(
    `SELECT a.*, c.name AS client_name, c.phone AS client_phone, c.doc_id AS client_doc, u.name AS stylist_name, u.color AS stylist_color
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN users u ON u.id = a.stylist_id
     WHERE a.id = $1`,
    [id]
  );

  res.json({ appointment: (await enrichAppointments([updated]))[0] });
});

// Update status, stylist_notes, or checkout payment
router.patch('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM appointments WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Cita no encontrada.' });
  }

  if (req.user.role === 'stylist' && existing.stylist_id !== req.user.id) {
    return res.status(403).json({ error: 'Solo puedes actualizar tus propias citas.' });
  }

  const {
    status = existing.status,
    stylist_notes = existing.stylist_notes,
    notes = existing.notes,
    payment_method = existing.payment_method,
    paid = existing.paid
  } = req.body || {};

  if (!['pending', 'confirmed', 'in_progress', 'completed', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Estado de cita inválido.' });
  }

  let bcvRate = existing.bcv_rate;
  let totalVes = existing.total_ves;

  if (Number(paid) === 1 && existing.paid === 0) {
    const bcvInfo = await getCurrentBcvRate();
    bcvRate = bcvInfo.rate;
    totalVes = Number((existing.total_usd * bcvRate).toFixed(2));
  }

  if (req.user.role === 'stylist') {
    await execute('UPDATE appointments SET status = $1, stylist_notes = $2 WHERE id = $3', [
      status,
      stylist_notes.trim(),
      id
    ]);
  } else {
    await execute(
      `UPDATE appointments
       SET status = $1, stylist_notes = $2, notes = $3, payment_method = $4, paid = $5, bcv_rate = $6, total_ves = $7
       WHERE id = $8`,
      [status, stylist_notes.trim(), notes.trim(), payment_method, Number(paid) ? 1 : 0, bcvRate, totalVes, id]
    );
  }

  const updated = await queryOne(
    `SELECT a.*, c.name AS client_name, c.phone AS client_phone, u.name AS stylist_name, u.color AS stylist_color
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     JOIN users u ON u.id = a.stylist_id
     WHERE a.id = $1`,
    [id]
  );

  res.json({ appointment: (await enrichAppointments([updated]))[0] });
});

export default router;
