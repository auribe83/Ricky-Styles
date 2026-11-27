import { Router } from 'express';
import { queryAll, queryOne, execute } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const q = (req.query.q || '').trim();
  let clients;
  if (q) {
    const like = `%${q}%`;
    clients = await queryAll(
      `SELECT c.*,
        (SELECT COUNT(*)::int FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS total_visits,
        (SELECT MAX(a.date) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS last_visit
       FROM clients c
       WHERE c.name ILIKE $1 OR c.phone ILIKE $1 OR c.email ILIKE $1 OR c.doc_id ILIKE $1
       ORDER BY c.name ASC
       LIMIT 100`,
      [like]
    );
  } else {
    clients = await queryAll(
      `SELECT c.*,
        (SELECT COUNT(*)::int FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS total_visits,
        (SELECT MAX(a.date) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS last_visit
       FROM clients c
       ORDER BY c.created_at DESC, c.name ASC
       LIMIT 200`
    );
  }
  res.json({ clients });
});

router.get('/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const client = await queryOne('SELECT * FROM clients WHERE id = $1', [id]);
  if (!client) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }

  const history = await queryAll(
    `SELECT a.id, a.date, a.start_time, a.end_time, a.status, a.total_usd, a.total_ves, a.payment_method, a.paid, a.notes, a.stylist_notes,
            u.name AS stylist_name, u.color AS stylist_color
     FROM appointments a
     JOIN users u ON u.id = a.stylist_id
     WHERE a.client_id = $1
     ORDER BY a.date DESC, a.start_time DESC`,
    [id]
  );

  const enrichedHistory = await Promise.all(
    history.map(async (appt) => ({
      ...appt,
      services: await queryAll(
        'SELECT service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = $1',
        [appt.id]
      )
    }))
  );

  res.json({ client, history: enrichedHistory });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const { name, phone, doc_id = '', email = '', notes = '' } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'El nombre y el teléfono del cliente son obligatorios.' });
  }

  const client = await queryOne(
    `INSERT INTO clients (name, phone, doc_id, email, notes)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name.trim(), phone.trim(), doc_id.trim().toUpperCase(), email.trim(), notes.trim()]
  );

  res.status(201).json({ client });
});

router.put('/:id', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM clients WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }

  const {
    name = existing.name,
    phone = existing.phone,
    doc_id = existing.doc_id || '',
    email = existing.email,
    notes = existing.notes
  } = req.body || {};

  const updated = await queryOne(
    `UPDATE clients SET name = $1, phone = $2, doc_id = $3, email = $4, notes = $5
     WHERE id = $6
     RETURNING *`,
    [name.trim(), phone.trim(), doc_id.trim().toUpperCase(), email.trim(), notes.trim(), id]
  );

  res.json({ client: updated });
});

router.delete('/:id', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM clients WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }

  const inv = await queryOne('SELECT COUNT(*)::int AS c FROM invoices WHERE client_id = $1', [id]);
  if (inv.c > 0) {
    return res.status(409).json({ error: 'No se puede eliminar este cliente porque tiene facturas emitidas.' });
  }

  const appt = await queryOne('SELECT COUNT(*)::int AS c FROM appointments WHERE client_id = $1', [id]);
  if (appt.c > 0) {
    return res.status(409).json({ error: 'No se puede eliminar este cliente porque tiene citas registradas en su historial.' });
  }

  await execute('DELETE FROM clients WHERE id = $1', [id]);
  res.json({ ok: true });
});

export default router;
