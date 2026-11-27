import { Router } from 'express';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const q = (req.query.q || '').trim();
  const params = [];
  let where = '';
  if (q) {
    const like = `%${q}%`;
    where = 'WHERE c.caller_name LIKE ? OR c.phone LIKE ? OR c.notes LIKE ?';
    params.push(like, like, like);
  }

  const calls = db.prepare(`
    SELECT c.*, u.name AS attended_by_name
    FROM calls c
    LEFT JOIN users u ON u.id = c.attended_by
    ${where}
    ORDER BY c.id DESC
    LIMIT 200
  `).all(...params);

  res.json({ calls });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const { caller_name, phone, direction = 'entrante', outcome = 'Consulta de precios', notes = '' } = req.body || {};
  if (!caller_name || !phone) {
    return res.status(400).json({ error: 'Nombre y teléfono son obligatorios.' });
  }

  const result = db.prepare(`
    INSERT INTO calls (caller_name, phone, direction, outcome, notes, attended_by)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(caller_name.trim(), phone.trim(), direction, outcome, notes.trim(), req.user.id);

  const created = db.prepare(`
    SELECT c.*, u.name AS attended_by_name
    FROM calls c
    LEFT JOIN users u ON u.id = c.attended_by
    WHERE c.id = ?
  `).get(result.lastInsertRowid);

  res.status(201).json({ call: created });
});

router.patch('/:id', requireAuth, requireRoles('admin', 'reception'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM calls WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Llamada no encontrada.' });
  }

  const {
    outcome = existing.outcome,
    notes = existing.notes,
    appointment_id = existing.appointment_id
  } = req.body || {};

  db.prepare('UPDATE calls SET outcome = ?, notes = ?, appointment_id = ? WHERE id = ?')
    .run(outcome, notes.trim(), appointment_id, id);

  const updated = db.prepare(`
    SELECT c.*, u.name AS attended_by_name
    FROM calls c
    LEFT JOIN users u ON u.id = c.attended_by
    WHERE c.id = ?
  `).get(id);

  res.json({ call: updated });
});

export default router;
