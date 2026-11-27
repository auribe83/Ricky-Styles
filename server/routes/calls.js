import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const q = (req.query.q || '').trim();
  const params = [];
  let where = '';
  if (q) {
    params.push(`%${q}%`);
    where = 'WHERE c.caller_name ILIKE $1 OR c.phone ILIKE $1 OR c.notes ILIKE $1';
  }

  const calls = await queryAll(
    `SELECT c.*, u.name AS attended_by_name
     FROM calls c
     LEFT JOIN users u ON u.id = c.attended_by
     ${where}
     ORDER BY c.id DESC
     LIMIT 200`,
    params
  );

  res.json({ calls });
});

router.post('/', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const { caller_name, phone, direction = 'entrante', outcome = 'Consulta de precios', notes = '' } = req.body || {};
  if (!caller_name || !phone) {
    return res.status(400).json({ error: 'Nombre y teléfono son obligatorios.' });
  }

  const inserted = await queryOne(
    `INSERT INTO calls (caller_name, phone, direction, outcome, notes, attended_by)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id`,
    [caller_name.trim(), phone.trim(), direction, outcome, notes.trim(), req.user.id]
  );

  const created = await queryOne(
    `SELECT c.*, u.name AS attended_by_name
     FROM calls c
     LEFT JOIN users u ON u.id = c.attended_by
     WHERE c.id = $1`,
    [inserted.id]
  );

  res.status(201).json({ call: created });
});

router.patch('/:id', requireAuth, requireRoles('admin', 'reception'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM calls WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Llamada no encontrada.' });
  }

  const {
    outcome = existing.outcome,
    notes = existing.notes,
    appointment_id = existing.appointment_id
  } = req.body || {};

  await queryOne('UPDATE calls SET outcome = $1, notes = $2, appointment_id = $3 WHERE id = $4', [
    outcome,
    notes.trim(),
    appointment_id,
    id
  ]);

  const updated = await queryOne(
    `SELECT c.*, u.name AS attended_by_name
     FROM calls c
     LEFT JOIN users u ON u.id = c.attended_by
     WHERE c.id = $1`,
    [id]
  );

  res.json({ call: updated });
});

export default router;
