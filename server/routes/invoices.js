import { Router } from 'express';
import { queryAll, queryOne, execute } from '../db.js';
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

async function getFiscalSettings() {
  const result = { ...DEFAULT_FISCAL };
  const rows = await queryAll("SELECT key, value FROM settings WHERE key LIKE 'fiscal_%'");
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

async function nextNumbers() {
  const last = await queryOne('SELECT id FROM invoices ORDER BY id DESC LIMIT 1');
  const num = (last ? last.id : 0) + 1;
  return {
    invoiceNumber: String(num).padStart(8, '0'),
    controlNumber: `00-${String(num).padStart(8, '0')}`
  };
}

router.get('/fiscal-settings', requireAuth, async (req, res) => {
  res.json({ fiscal: await getFiscalSettings() });
});

router.put('/fiscal-settings', requireAuth, requireRoles('admin'), async (req, res) => {
  const allowed = ['fiscal_name', 'fiscal_rif', 'fiscal_address', 'fiscal_phone', 'fiscal_iva_rate', 'fiscal_legend'];
  for (const key of allowed) {
    if (req.body && req.body[key] !== undefined) {
      await execute(
        `INSERT INTO settings (key, value, updated_at)
         VALUES ($1, $2, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
         ON CONFLICT(key) DO UPDATE SET
           value = EXCLUDED.value,
           updated_at = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`,
        [key, String(req.body[key]).trim()]
      );
    }
  }
  res.json({ fiscal: await getFiscalSettings() });
});

router.get('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const q = (req.query.q || '').trim();
  const { from, to, status } = req.query;
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    const p = `$${params.length}`;
    conditions.push(`(i.invoice_number ILIKE ${p} OR i.control_number ILIKE ${p} OR i.client_name ILIKE ${p} OR i.client_doc ILIKE ${p} OR i.client_phone ILIKE ${p})`);
  }
  if (status && ['paid', 'pending', 'cancelled'].includes(status)) {
    params.push(status);
    conditions.push(`COALESCE(i.status, 'paid') = $${params.length}`);
  }
  if (from) {
    params.push(from);
    conditions.push(`((i.created_at::timestamp - interval '4 hours')::date) >= $${params.length}::date`);
  }
  if (to) {
    params.push(to);
    conditions.push(`((i.created_at::timestamp - interval '4 hours')::date) <= $${params.length}::date`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const rows = await queryAll(
    `SELECT i.*, u.name AS issued_by_name
     FROM invoices i
     LEFT JOIN users u ON u.id = i.issued_by
     ${where}
     ORDER BY i.id DESC
     LIMIT 200`,
    params
  );

  const invoices = await Promise.all(
    rows.map(async (inv) => ({
      ...inv,
      services: inv.appointment_id
        ? await queryAll(
            'SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = $1',
            [inv.appointment_id]
          )
        : []
    }))
  );

  res.json({ invoices, fiscal: await getFiscalSettings() });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const {
    appointment_id,
    client_doc = '',
    payment_method = 'Pago Móvil',
    payment_condition = 'Contado',
    status: requestedStatus
  } = req.body || {};

  if (!appointment_id) {
    return res.status(400).json({ error: 'Selecciona una cita para facturar.' });
  }
  if (!client_doc.trim()) {
    return res.status(400).json({ error: 'La Cédula o RIF del cliente es obligatoria según normativa SENIAT.' });
  }

  const invoiceStatus = ['paid', 'pending'].includes(requestedStatus)
    ? requestedStatus
    : (payment_condition === 'Crédito' ? 'pending' : 'paid');

  const existingInv = await queryOne(
    "SELECT * FROM invoices WHERE appointment_id = $1 AND COALESCE(status, 'paid') != 'cancelled'",
    [Number(appointment_id)]
  );
  if (existingInv) {
    return res.status(409).json({ error: `Esta cita ya tiene la factura N° ${existingInv.invoice_number}.` });
  }

  const appt = await queryOne(
    `SELECT a.*, c.name AS client_name, c.phone AS client_phone
     FROM appointments a
     JOIN clients c ON c.id = a.client_id
     WHERE a.id = $1`,
    [Number(appointment_id)]
  );

  if (!appt) {
    return res.status(404).json({ error: 'Cita no encontrada.' });
  }

  const fiscal = await getFiscalSettings();
  const ivaRate = Number(fiscal.fiscal_iva_rate ?? 16);
  const bcv = await getCurrentBcvRate();

  const subtotalUsd = Number(appt.total_usd || 0);
  const ivaUsd = Number(((subtotalUsd * ivaRate) / 100).toFixed(2));
  const preIgtfUsd = subtotalUsd + ivaUsd;
  const isForeignCurrency = payment_method === 'Efectivo $' || payment_method === 'Zelle / Transferencia';
  const igtfRate = isForeignCurrency ? 3 : 0;
  const igtfUsd = igtfRate > 0 ? Number(((preIgtfUsd * igtfRate) / 100).toFixed(2)) : 0;
  const totalUsd = Number((preIgtfUsd + igtfUsd).toFixed(2));

  const subtotalVes = Number((subtotalUsd * bcv.rate).toFixed(2));
  const ivaVes = Number((ivaUsd * bcv.rate).toFixed(2));
  const igtfVes = Number((igtfUsd * bcv.rate).toFixed(2));
  const totalVes = Number((totalUsd * bcv.rate).toFixed(2));

  const { invoiceNumber, controlNumber } = await nextNumbers();
  const { date: issuedDate, time: issuedTime } = getVenezuelaDateTimeParts();

  const created = await queryOne(
    `INSERT INTO invoices (
       invoice_number, control_number, issued_date, issued_time,
       appointment_id, client_id, client_name, client_doc, client_phone,
       subtotal_usd, iva_rate, iva_usd, igtf_rate, igtf_usd, total_usd,
       bcv_rate, subtotal_ves, iva_ves, igtf_ves, total_ves,
       payment_method, payment_condition, status, issued_by
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24)
     RETURNING *`,
    [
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
      igtfRate,
      igtfUsd,
      totalUsd,
      bcv.rate,
      subtotalVes,
      ivaVes,
      igtfVes,
      totalVes,
      payment_method,
      payment_condition,
      invoiceStatus,
      req.user.id
    ]
  );

  if (invoiceStatus === 'paid') {
    await execute(
      `UPDATE appointments
       SET status = 'completed', paid = 1, payment_method = $1, bcv_rate = $2, total_ves = $3
       WHERE id = $4`,
      [payment_method, bcv.rate, totalVes, appt.id]
    );
  } else {
    await execute(
      `UPDATE appointments
       SET paid = 0, payment_method = $1, bcv_rate = $2, total_ves = $3
       WHERE id = $4`,
      [payment_method, bcv.rate, totalVes, appt.id]
    );
  }

  await execute("UPDATE clients SET doc_id = $1 WHERE id = $2 AND (doc_id IS NULL OR doc_id = '')", [
    client_doc.trim().toUpperCase(),
    appt.client_id
  ]);

  const services = await queryAll(
    'SELECT service_id, service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = $1',
    [appt.id]
  );

  res.status(201).json({ invoice: { ...created, services }, fiscal });
});

router.patch('/:id/status', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const { status } = req.body || {};

  if (!['paid', 'pending', 'cancelled'].includes(status)) {
    return res.status(400).json({ error: 'Estatus inválido. Usa paid, pending o cancelled.' });
  }
  if (status === 'cancelled' && req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Solo un Administrador puede anular facturas.' });
  }

  const existing = await queryOne('SELECT * FROM invoices WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Factura no encontrada.' });
  }

  const updated = await queryOne(
    'UPDATE invoices SET status = $1 WHERE id = $2 RETURNING *',
    [status, id]
  );

  if (existing.appointment_id) {
    if (status === 'paid') {
      await execute(
        "UPDATE appointments SET status = 'completed', paid = 1 WHERE id = $1",
        [existing.appointment_id]
      );
    } else {
      await execute(
        'UPDATE appointments SET paid = 0 WHERE id = $1',
        [existing.appointment_id]
      );
    }
  }

  res.json({ invoice: updated });
});

export default router;
