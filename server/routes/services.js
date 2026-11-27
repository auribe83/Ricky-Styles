import { Router } from 'express';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, (req, res) => {
  const includeInactive = req.query.all === '1' && req.user.role === 'admin';
  const services = includeInactive
    ? db.prepare('SELECT * FROM services ORDER BY category ASC, name ASC').all()
    : db.prepare('SELECT * FROM services WHERE active = 1 ORDER BY category ASC, name ASC').all();
  res.json({ services });
});

router.post('/', requireAuth, requireRoles('admin'), (req, res) => {
  const { name, category = 'General', price_usd, duration_min = 30 } = req.body || {};
  if (!name || Number(price_usd) <= 0) {
    return res.status(400).json({ error: 'Nombre y precio en dólares válido son obligatorios.' });
  }
  const result = db.prepare(`
    INSERT INTO services (name, category, price_usd, duration_min)
    VALUES (?, ?, ?, ?)
  `).run(name.trim(), category.trim(), Number(price_usd), Number(duration_min) || 30);

  const service = db.prepare('SELECT * FROM services WHERE id = ?').get(result.lastInsertRowid);
  res.status(201).json({ service });
});

router.put('/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Servicio no encontrado.' });
  }

  const {
    name = existing.name,
    category = existing.category,
    price_usd = existing.price_usd,
    duration_min = existing.duration_min,
    active = existing.active
  } = req.body || {};

  db.prepare(`
    UPDATE services SET name = ?, category = ?, price_usd = ?, duration_min = ?, active = ?
    WHERE id = ?
  `).run(name.trim(), category.trim(), Number(price_usd), Number(duration_min), Number(active) ? 1 : 0, id);

  const updated = db.prepare('SELECT * FROM services WHERE id = ?').get(id);
  res.json({ service: updated });
});

export default router;
