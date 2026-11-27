import { Router } from 'express';
import db from '../db.js';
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

function enrichAppointments(rows) {
  const svcStmt = db.prepare('SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = ?');
  return rows.map((row) => ({
    ...row,
    services: svcStmt.all(row.id)
  }));
}

// List appointments (stylist only sees their own; admin & reception see all)
router.get('/', requireAuth, (req, res) => {
  const { date, from, to, stylist_id, status } = req.query;

  const conditions = [];
  const params = [];

  if (req.user.role === 'stylist') {
    conditions.push('a.stylist_id = ?');
    params.push(req.user.id);
  } else if (stylist_id) {
    conditions.push('a.stylist_id = ?');
    params.push(Number(stylist_id));
  }

  if (date) {
    conditions.push('a.date = ?');
    params.push(date);
  } else {
    if (from) {
      conditions.push('a.date >= ?');
      params.push(from);
    }
    if (to) {
      conditions.push('a.date <= ?');
      params.push(to);
    }
  }

  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT a.*,
           c.name AS client_name, c.phone AS client_phone, c.doc_id AS client_doc, c.notes AS client_notes,
           u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    JOIN users u ON u.id = a.stylist_id
    ${where}
    ORDER BY a.date ASC, a.start_time ASC
  `).all(...params);

  res.json({ appointments: enrichAppointments(rows) });
});

// Admin consolidation summary
router.get('/consolidation', requireAuth, requireRoles('admin'), (req, res) => {
  const { from, to, stylist_id, status } = req.query;
  const conditions = [];
  const params = [];

  if (from) {
    conditions.push('a.date >= ?');
    params.push(from);
  }
  if (to) {
    conditions.push('a.date <= ?');
    params.push(to);
  }
  if (stylist_id) {
    conditions.push('a.stylist_id = ?');
    params.push(Number(stylist_id));
  }
  if (status) {
    conditions.push('a.status = ?');
    params.push(status);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db.prepare(`
    SELECT a.*,
           c.name AS client_name, c.phone AS client_phone,
           u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    JOIN users u ON u.id = a.stylist_id
    ${where}
    ORDER BY a.date DESC, a.start_time DESC
  `).all(...params);

  const appointments = enrichAppointments(rows);

  const activeAppts = appointments.filter((a) => a.status !== 'cancelled');
  const completedAppts = appointments.filter((a) => a.status === 'completed');
  const paidAppts = appointments.filter((a) => a.paid === 1 && a.status !== 'cancelled');

  const totalRevenueUsd = paidAppts.reduce((sum, a) => sum + Number(a.total_usd || 0), 0);
  const totalRevenueVes = paidAppts.reduce((sum, a) => sum + Number(a.total_ves || 0), 0);
  const estimatedUsd = activeAppts.reduce((sum, a) => sum + Number(a.total_usd || 0), 0);

  // Breakdown by stylist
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

  // Load selected services
  const placeholders = service_ids.map(() => '?').join(',');
  const selectedServices = db.prepare(`SELECT * FROM services WHERE id IN (${placeholders}) AND active = 1`).all(...service_ids);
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

  // Check stylist conflict
  const conflict = db.prepare(`
    SELECT a.id, a.start_time, a.end_time, c.name AS client_name
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    WHERE a.stylist_id = ?
      AND a.date = ?
      AND a.status != 'cancelled'
      AND (a.start_time < ? AND a.end_time > ?)
  `).get(Number(stylist_id), date, end_time, start_time);

  if (conflict) {
    return res.status(409).json({
      error: `El peluquero ya tiene una cita con ${conflict.client_name} de ${conflict.start_time} a ${conflict.end_time}.`
    });
  }

  const bcvInfo = await getCurrentBcvRate();
  const totalVes = Number((totalUsd * bcvInfo.rate).toFixed(2));

  const result = db.prepare(`
    INSERT INTO appointments (client_id, stylist_id, created_by, date, start_time, end_time, status, total_usd, bcv_rate, total_ves, booking_source, notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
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
  );

  const apptId = result.lastInsertRowid;
  const insertSvc = db.prepare(`
    INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
    VALUES (?, ?, ?, ?, ?)
  `);
  for (const svc of selectedServices) {
    insertSvc.run(apptId, svc.id, svc.name, svc.price_usd, svc.duration_min);
  }

  const created = db.prepare(`
    SELECT a.*, c.name AS client_name, c.phone AS client_phone, u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    JOIN users u ON u.id = a.stylist_id
    WHERE a.id = ?
  `).get(apptId);

  res.status(201).json({ appointment: enrichAppointments([created])[0] });
});

// Full edit / reschedule appointment (Admin or Reception)
router.put('/:id', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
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
    const placeholders = service_ids.map(() => '?').join(',');
    selectedServices = db.prepare(`SELECT * FROM services WHERE id IN (${placeholders}) AND active = 1`).all(...service_ids);
  } else {
    selectedServices = db.prepare('SELECT service_id AS id, service_name AS name, price_usd, duration_min FROM appointment_services WHERE appointment_id = ?').all(id);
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

  // Check stylist conflict excluding this appointment
  const conflict = db.prepare(`
    SELECT a.id, a.start_time, a.end_time, c.name AS client_name
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    WHERE a.stylist_id = ?
      AND a.date = ?
      AND a.id != ?
      AND a.status != 'cancelled'
      AND (a.start_time < ? AND a.end_time > ?)
  `).get(Number(stylist_id), date, id, end_time, start_time);

  if (conflict) {
    return res.status(409).json({
      error: `El peluquero ya tiene una cita con ${conflict.client_name} de ${conflict.start_time} a ${conflict.end_time}.`
    });
  }

  const bcvInfo = await getCurrentBcvRate();
  const totalVes = Number((totalUsd * bcvInfo.rate).toFixed(2));

  db.prepare(`
    UPDATE appointments
    SET client_id = ?, stylist_id = ?, date = ?, start_time = ?, end_time = ?,
        total_usd = ?, bcv_rate = ?, total_ves = ?, booking_source = ?, notes = ?
    WHERE id = ?
  `).run(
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
  );

  if (Array.isArray(service_ids) && service_ids.length > 0) {
    db.prepare('DELETE FROM appointment_services WHERE appointment_id = ?').run(id);
    const insertSvc = db.prepare(`
      INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const svc of selectedServices) {
      insertSvc.run(id, svc.id, svc.name, svc.price_usd, svc.duration_min);
    }
  }

  const updated = db.prepare(`
    SELECT a.*, c.name AS client_name, c.phone AS client_phone, c.doc_id AS client_doc, u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    JOIN users u ON u.id = a.stylist_id
    WHERE a.id = ?
  `).get(id);

  res.json({ appointment: enrichAppointments([updated])[0] });
});

// Update status, stylist_notes, or checkout payment
router.patch('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM appointments WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Cita no encontrada.' });
  }

  // Stylists can only update their own appointments (status and stylist_notes)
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

  // Refresh BCV conversion when marking as paid if needed
  if (Number(paid) === 1 && existing.paid === 0) {
    const bcvInfo = await getCurrentBcvRate();
    bcvRate = bcvInfo.rate;
    totalVes = Number((existing.total_usd * bcvRate).toFixed(2));
  }

  if (req.user.role === 'stylist') {
    db.prepare('UPDATE appointments SET status = ?, stylist_notes = ? WHERE id = ?')
      .run(status, stylist_notes.trim(), id);
  } else {
    db.prepare(`
      UPDATE appointments
      SET status = ?, stylist_notes = ?, notes = ?, payment_method = ?, paid = ?, bcv_rate = ?, total_ves = ?
      WHERE id = ?
    `).run(status, stylist_notes.trim(), notes.trim(), payment_method, Number(paid) ? 1 : 0, bcvRate, totalVes, id);
  }

  const updated = db.prepare(`
    SELECT a.*, c.name AS client_name, c.phone AS client_phone, u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    JOIN users u ON u.id = a.stylist_id
    WHERE a.id = ?
  `).get(id);

  res.json({ appointment: enrichAppointments([updated])[0] });
});

export default router;
