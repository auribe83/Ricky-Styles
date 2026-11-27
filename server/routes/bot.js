import { Router } from 'express';
import { queryAll, queryOne, execute } from '../db.js';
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

router.get('/init', async (req, res) => {
  const [stylists, services, bcv] = await Promise.all([
    queryAll("SELECT id, name, specialty, color FROM users WHERE role = 'stylist' AND active = 1 ORDER BY name ASC"),
    queryAll('SELECT id, name, category, price_usd, duration_min FROM services WHERE active = 1 ORDER BY category ASC, name ASC'),
    getCurrentBcvRate()
  ]);
  res.json({ stylists, services, bcv });
});

router.post('/check-client', async (req, res) => {
  const phone = (req.body?.phone || '').trim();
  if (!phone) {
    return res.status(400).json({ error: 'Ingresa tu número de teléfono.' });
  }
  const normalized = phone.replace(/\D/g, '');
  const clients = await queryAll('SELECT id, name, phone FROM clients');
  const match = clients.find((c) => c.phone.replace(/\D/g, '') === normalized || c.phone.trim() === phone);

  if (match) {
    return res.json({ found: true, client: match });
  }
  res.json({ found: false });
});

router.post('/available-slots', async (req, res) => {
  const { stylist_id, date, duration_min = 30 } = req.body || {};
  if (!stylist_id || !date) {
    return res.status(400).json({ error: 'Falta peluquero o fecha.' });
  }

  const existing = await queryAll(
    `SELECT start_time, end_time
     FROM appointments
     WHERE stylist_id = $1 AND date = $2 AND status != 'cancelled'`,
    [Number(stylist_id), date]
  );

  const slots = [];
  for (let start = 9 * 60; start < 20 * 60; start += 30) {
    const end = start + Number(duration_min);
    if (end > 20 * 60 + 30) continue;

    const startStr = minutesToTime(start);
    const endStr = minutesToTime(end);
    const hasConflict = existing.some((a) => a.start_time < endStr && a.end_time > startStr);
    if (!hasConflict) {
      slots.push(startStr);
    }
  }

  res.json({ slots });
});

router.post('/book', async (req, res) => {
  const { client_id, client_name, client_phone, stylist_id, date, start_time, service_ids = [] } = req.body || {};

  if (!stylist_id || !date || !start_time || !Array.isArray(service_ids) || service_ids.length === 0) {
    return res.status(400).json({ error: 'Faltan datos para agendar tu cita.' });
  }

  let finalClientId = client_id ? Number(client_id) : null;
  let registeredNewClient = false;

  if (!finalClientId) {
    if (!client_name || !client_phone) {
      return res.status(400).json({ error: 'Necesitamos tu nombre y teléfono para registrarte.' });
    }
    const clientRes = await queryOne(
      `INSERT INTO clients (name, phone, notes)
       VALUES ($1, $2, 'Registrado automáticamente por el Bot Asistente')
       RETURNING id`,
      [client_name.trim(), client_phone.trim()]
    );
    finalClientId = Number(clientRes.id);
    registeredNewClient = true;
  }

  const selectedServices = await queryAll(
    'SELECT * FROM services WHERE id = ANY($1::int[]) AND active = 1',
    [service_ids.map(Number)]
  );
  if (selectedServices.length === 0) {
    return res.status(400).json({ error: 'Servicios no válidos.' });
  }

  const totalDuration = selectedServices.reduce((s, item) => s + Number(item.duration_min), 0);
  const totalUsd = selectedServices.reduce((s, item) => s + Number(item.price_usd), 0);
  const end_time = minutesToTime(timeToMinutes(start_time) + totalDuration);

  const conflict = await queryOne(
    `SELECT id FROM appointments
     WHERE stylist_id = $1 AND date = $2 AND status != 'cancelled'
       AND (start_time < $3 AND end_time > $4)`,
    [Number(stylist_id), date, end_time, start_time]
  );

  if (conflict) {
    return res.status(409).json({ error: 'Ese horario acaba de ocuparse. Por favor elige otro.' });
  }

  const bcv = await getCurrentBcvRate();
  const totalVes = Number((totalUsd * bcv.rate).toFixed(2));

  const apptRes = await queryOne(
    `INSERT INTO appointments (client_id, stylist_id, date, start_time, end_time, status, total_usd, bcv_rate, total_ves, booking_source, notes)
     VALUES ($1, $2, $3, $4, $5, 'confirmed', $6, $7, $8, 'Bot Asistente', 'Agendada por el cliente vía Bot')
     RETURNING id`,
    [finalClientId, Number(stylist_id), date, start_time, end_time, Number(totalUsd.toFixed(2)), bcv.rate, totalVes]
  );

  const apptId = Number(apptRes.id);
  for (const svc of selectedServices) {
    await execute(
      `INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
       VALUES ($1, $2, $3, $4, $5)`,
      [apptId, svc.id, svc.name, svc.price_usd, svc.duration_min]
    );
  }

  const stylist = await queryOne('SELECT name FROM users WHERE id = $1', [Number(stylist_id)]);
  const client = await queryOne('SELECT id, name, phone FROM clients WHERE id = $1', [finalClientId]);

  res.status(201).json({
    registeredNewClient,
    client,
    appointment: {
      id: apptId,
      date,
      start_time,
      end_time,
      stylist_name: stylist?.name || '',
      total_usd: Number(totalUsd.toFixed(2)),
      total_ves: totalVes,
      services: selectedServices.map((s) => s.name)
    }
  });
});

export default router;
