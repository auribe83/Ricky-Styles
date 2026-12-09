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
  const { name, category = 'General', price_usd, duration_min = 30, image_url = '' } = req.body || {};
  if (!name || Number(price_usd) <= 0) {
    return res.status(400).json({ error: 'Nombre y precio en dólares válido son obligatorios.' });
  }
  const service = await queryOne(
    `INSERT INTO services (name, category, price_usd, duration_min, image_url)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING *`,
    [name.trim(), category.trim(), Number(price_usd), Number(duration_min) || 30, String(image_url || '').trim()]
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
    image_url = existing.image_url || '',
    active = existing.active
  } = req.body || {};

  const updated = await queryOne(
    `UPDATE services SET name = $1, category = $2, price_usd = $3, duration_min = $4, image_url = $5, active = $6
     WHERE id = $7
     RETURNING *`,
    [name.trim(), category.trim(), Number(price_usd), Number(duration_min), String(image_url || '').trim(), Number(active) ? 1 : 0, id]
  );

  res.json({ service: updated });
});

export default router;
