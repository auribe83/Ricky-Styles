import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/', requireAuth, async (req, res) => {
  const includeInactive = req.query.all === '1' && req.user.role === 'admin';
  const services = includeInactive
    ? await queryAll('SELECT * FROM services ORDER BY category ASC, name ASC')
    : await queryAll('SELECT * FROM services WHERE active = 1 ORDER BY category ASC, name ASC');
  res.json({ services });
});

router.post('/', requireAuth, requireRoles('admin'), async (req, res) => {
  const { name, category = 'General', price_usd, duration_min = 30 } = req.body || {};
  if (!name || Number(price_usd) <= 0) {
    return res.status(400).json({ error: 'Nombre y precio en dólares válido son obligatorios.' });
  }
  const service = await queryOne(
    `INSERT INTO services (name, category, price_usd, duration_min)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [name.trim(), category.trim(), Number(price_usd), Number(duration_min) || 30]
  );
  res.status(201).json({ service });
});

router.put('/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM services WHERE id = $1', [id]);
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

  const updated = await queryOne(
    `UPDATE services SET name = $1, category = $2, price_usd = $3, duration_min = $4, active = $5
     WHERE id = $6
     RETURNING *`,
    [name.trim(), category.trim(), Number(price_usd), Number(duration_min), Number(active) ? 1 : 0, id]
  );

  res.json({ service: updated });
});

export default router;
