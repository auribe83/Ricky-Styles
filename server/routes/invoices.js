import { Router } from 'express';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';
import { getCurrentBcvRate } from './bcv.js';

const router = Router();

const DEFAULT_FISCAL = {
  fiscal_name: 'Ricky Styles C.A.',
  fiscal_rif: 'J-00000000-0',
  fiscal_address: 'Caracas, Venezuela',
  fiscal_phone: '0212-0000000',
  fiscal_iva_rate: '16',
  fiscal_legend: 'Documento digital emitido conforme a la Providencia SNAT/2026/00093 (SENIAT)'
};

function getFiscalSettings() {
  const result = { ...DEFAULT_FISCAL };
  const rows = db.prepare("SELECT key, value FROM settings WHERE key LIKE 'fiscal_%'").all();
  for (const r of rows) {
    result[r.key] = r.value;
  }
  return result;
}

function getVenezuelaDateTimeParts() {
  const now = new Date();
  const date = new Intl.DateTimeFormat('es-VE', {
    timeZone: 'America/Caracas',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric'
  }).format(now);

  // Format HH:MM:SS a.m./p.m. as required by SNAT/2026/00093
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Caracas',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true
  }).formatToParts(now);

  const get = (type) => parts.find((p) => p.type === type)?.value || '00';
  const period = get('dayPeriod').toLowerCase() === 'pm' ? 'p.m.' : 'a.m.';
  const time = `${get('hour')}:${get('minute')}:${get('second')} ${period}`;

  return { date, time };
}

function nextNumbers() {
  const last = db.prepare('SELECT id FROM invoices ORDER BY id DESC LIMIT 1').get();
  const num = (last ? last.id : 0) + 1;
  return {
    invoiceNumber: String(num).padStart(8, '0'),
    controlNumber: `00-${String(num).padStart(8, '0')}`
  };
}

router.get('/fiscal-settings', requireAuth, (req, res) => {
  res.json({ fiscal: getFiscalSettings() });
});

router.put('/fiscal-settings', requireAuth, requireRoles('admin'), (req, res) => {
  const allowed = ['fiscal_name', 'fiscal_rif', 'fiscal_address', 'fiscal_phone', 'fiscal_iva_rate', 'fiscal_legend'];
  const upsert = db.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, datetime('now'))
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
  `);
  for (const key of allowed) {
    if (req.body && req.body[key] !== undefined) {
      upsert.run(key, String(req.body[key]).trim());
    }
  }
  res.json({ fiscal: getFiscalSettings() });
});

router.get('/', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const q = (req.query.q || '').trim();
  const { from, to } = req.query;
  const conditions = [];
  const params = [];

  if (q) {
    const like = `%${q}%`;
    conditions.push('(i.invoice_number LIKE ? OR i.control_number LIKE ? OR i.client_name LIKE ? OR i.client_doc LIKE ? OR i.client_phone LIKE ?)');
    params.push(like, like, like, like, like);
  }
  if (from) {
    conditions.push("date(i.created_at, '-4 hours') >= ?");
    params.push(from);
  }
  if (to) {
    conditions.push("date(i.created_at, '-4 hours') <= ?");
    params.push(to);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = db.prepare(`
    SELECT i.*, u.name AS issued_by_name
    FROM invoices i
    LEFT JOIN users u ON u.id = i.issued_by
    ${where}
    ORDER BY i.id DESC
    LIMIT 200
  `).all(...params);

  const svcStmt = db.prepare('SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = ?');
  const invoices = rows.map((inv) => ({
    ...inv,
    services: inv.appointment_id ? svcStmt.all(inv.appointment_id) : []
  }));

  res.json({ invoices, fiscal: getFiscalSettings() });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const {
    appointment_id,
    client_doc = '',
    payment_method = 'Pago Móvil',
    payment_condition = 'Contado'
  } = req.body || {};

  if (!appointment_id) {
    return res.status(400).json({ error: 'Selecciona una cita para facturar.' });
  }
  if (!client_doc.trim()) {
    return res.status(400).json({ error: 'La Cédula o RIF del cliente es obligatoria según normativa SENIAT.' });
  }

  const existingInv = db.prepare('SELECT * FROM invoices WHERE appointment_id = ?').get(Number(appointment_id));
  if (existingInv) {
    return res.status(409).json({ error: `Esta cita ya tiene la factura N° ${existingInv.invoice_number}.` });
  }

  const appt = db.prepare(`
    SELECT a.*, c.name AS client_name, c.phone AS client_phone
    FROM appointments a
    JOIN clients c ON c.id = a.client_id
    WHERE a.id = ?
  `).get(Number(appointment_id));

  if (!appt) {
    return res.status(404).json({ error: 'Cita no encontrada.' });
  }

  const fiscal = getFiscalSettings();
  const ivaRate = Number(fiscal.fiscal_iva_rate ?? 16);
  const bcv = await getCurrentBcvRate();

  const subtotalUsd = Number(appt.total_usd || 0);
  const ivaUsd = Number(((subtotalUsd * ivaRate) / 100).toFixed(2));
  const totalUsd = Number((subtotalUsd + ivaUsd).toFixed(2));

  const subtotalVes = Number((subtotalUsd * bcv.rate).toFixed(2));
  const ivaVes = Number((ivaUsd * bcv.rate).toFixed(2));
  const totalVes = Number((totalUsd * bcv.rate).toFixed(2));

  const { invoiceNumber, controlNumber } = nextNumbers();
  const { date: issuedDate, time: issuedTime } = getVenezuelaDateTimeParts();

  const result = db.prepare(`
    INSERT INTO invoices (
      invoice_number, control_number, issued_date, issued_time,
      appointment_id, client_id, client_name, client_doc, client_phone,
      subtotal_usd, iva_rate, iva_usd, total_usd,
      bcv_rate, subtotal_ves, iva_ves, total_ves,
      payment_method, payment_condition, issued_by
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    invoiceNumber,
    controlNumber,
    issuedDate,
    issuedTime,
    appt.id,
    appt.client_id,
    appt.client_name,
    client_doc.trim().toUpperCase(),
    appt.client_phone,
    subtotalUsd,
    ivaRate,
    ivaUsd,
    totalUsd,
    bcv.rate,
    subtotalVes,
    ivaVes,
    totalVes,
    payment_method,
    payment_condition,
    req.user.id
  );

  db.prepare(`
    UPDATE appointments
    SET status = 'completed', paid = 1, payment_method = ?, bcv_rate = ?, total_ves = ?
    WHERE id = ?
  `).run(payment_method, bcv.rate, totalVes, appt.id);

  // Save Cédula/RIF to client profile for future invoices
  db.prepare("UPDATE clients SET doc_id = ? WHERE id = ? AND (doc_id IS NULL OR doc_id = '')")
    .run(client_doc.trim().toUpperCase(), appt.client_id);

  const created = db.prepare('SELECT * FROM invoices WHERE id = ?').get(result.lastInsertRowid);
  const services = db.prepare('SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = ?').all(appt.id);

  res.status(201).json({ invoice: { ...created, services }, fiscal });
});

export default router;
