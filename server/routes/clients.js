import { Router } from 'express';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const q = (req.query.q || '').trim();
  let clients;
  if (q) {
    const like = `%${q}%`;
    clients = db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS total_visits,
        (SELECT MAX(a.date) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS last_visit
      FROM clients c
      WHERE c.name LIKE ? OR c.phone LIKE ? OR c.email LIKE ? OR c.doc_id LIKE ?
      ORDER BY c.name ASC
      LIMIT 100
    `).all(like, like, like, like);
  } else {
    clients = db.prepare(`
      SELECT c.*,
        (SELECT COUNT(*) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS total_visits,
        (SELECT MAX(a.date) FROM appointments a WHERE a.client_id = c.id AND a.status != 'cancelled') AS last_visit
      FROM clients c
      ORDER BY c.created_at DESC, c.name ASC
      LIMIT 200
    `).all();
  }
  res.json({ clients });
});

router.get('/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  if (!client) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }

  const history = db.prepare(`
    SELECT a.id, a.date, a.start_time, a.end_time, a.status, a.total_usd, a.total_ves, a.payment_method, a.paid, a.notes, a.stylist_notes,
           u.name AS stylist_name, u.color AS stylist_color
    FROM appointments a
    JOIN users u ON u.id = a.stylist_id
    WHERE a.client_id = ?
    ORDER BY a.date DESC, a.start_time DESC
  `).all(id);

  const servicesStmt = db.prepare('SELECT service_name, price_usd, duration_min FROM appointment_services WHERE appointment_id = ?');
  const enrichedHistory = history.map((appt) => ({
    ...appt,
    services: servicesStmt.all(appt.id)
  }));

  res.json({ client, history: enrichedHistory });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const { name, phone, doc_id = '', email = '', notes = '' } = req.body || {};
  if (!name || !phone) {
    return res.status(400).json({ error: 'El nombre y el teléfono del cliente son obligatorios.' });
  }

  const result = db.prepare(`
    INSERT INTO clients (name, phone, doc_id, email, notes)
    VALUES (?, ?, ?, ?, ?)
  `).run(name.trim(), phone.trim(), doc_id.trim().toUpperCase(), email.trim(), notes.trim());

  const client = db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ client });
});

router.put('/:id', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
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

  db.prepare(`
    UPDATE clients SET name = ?, phone = ?, doc_id = ?, email = ?, notes = ?
    WHERE id = ?
  `).run(name.trim(), phone.trim(), doc_id.trim().toUpperCase(), email.trim(), notes.trim(), id);

  const updated = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  res.json({ client: updated });
});

router.delete('/:id', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM clients WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Cliente no encontrado.' });
  }

  const invCount = db.prepare('SELECT COUNT(*) AS c FROM invoices WHERE client_id = ?').get(id).c;
  if (invCount > 0) {
    return res.status(409).json({ error: 'No se puede eliminar este cliente porque tiene facturas emitidas.' });
  }

  const apptCount = db.prepare('SELECT COUNT(*) AS c FROM appointments WHERE client_id = ?').get(id).c;
  if (apptCount > 0) {
    return res.status(409).json({ error: 'No se puede eliminar este cliente porque tiene citas registradas en su historial.' });
  }

  db.prepare('DELETE FROM clients WHERE id = ?').run(id);
  res.json({ ok: true });
});

export default router;
