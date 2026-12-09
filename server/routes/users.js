import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { queryAll, queryOne } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

// Public list of active stylists (needed for agenda & booking dropdowns)
router.get('/stylists', requireAuth, async (req, res) => {
  const stylists = await queryAll(
    "SELECT id, name, username, role, specialty, color, work_start, work_end, active FROM users WHERE role = 'stylist' AND active = 1 ORDER BY name ASC"
  );
  res.json({ stylists });
});

// Admin: list all users
router.get('/', requireAuth, requireRoles('admin'), async (req, res) => {
  const users = await queryAll(
    'SELECT id, name, username, phone, doc_id, role, specialty, color, work_start, work_end, active, created_at FROM users ORDER BY role ASC, name ASC'
  );
  res.json({ users });
});

// Admin: create user
router.post('/', requireAuth, requireRoles('admin'), async (req, res) => {
  const { name, username, phone, doc_id, password, role, specialty = '', color = '#0071E3', work_start = '09:00', work_end = '20:00' } = req.body || {};

  if (!name?.trim() || !username?.trim() || !phone?.trim() || !doc_id?.trim() || !password || !role) {
    return res.status(400).json({ error: 'Nombre, usuario, teléfono, cédula/RIF, contraseña y perfil son obligatorios.' });
  }
  if (!['admin', 'reception', 'stylist'].includes(role)) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }

  const cleanUsername = username.trim().toLowerCase();
  const exists = await queryOne('SELECT id FROM users WHERE username = $1', [cleanUsername]);
  if (exists) {
    return res.status(409).json({ error: 'Ese nombre de usuario ya existe.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const created = await queryOne(
    `INSERT INTO users (name, username, phone, doc_id, password_hash, role, specialty, color, work_start, work_end)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id, name, username, phone, doc_id, role, specialty, color, work_start, work_end, active, created_at`,
    [name.trim(), cleanUsername, phone.trim(), doc_id.trim(), hash, role, specialty.trim(), color, work_start, work_end]
  );

  res.status(201).json({ user: created });
});

// Admin: update user
router.put('/:id', requireAuth, requireRoles('admin'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = await queryOne('SELECT * FROM users WHERE id = $1', [id]);
  if (!existing) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }

  const {
    name = existing.name,
    username = existing.username,
    phone = existing.phone,
    doc_id = existing.doc_id,
    role = existing.role,
    specialty = existing.specialty,
    color = existing.color,
    work_start = existing.work_start,
    work_end = existing.work_end,
    active = existing.active,
    password
  } = req.body || {};

  if (!name?.trim() || !username?.trim() || !phone?.trim() || !doc_id?.trim()) {
    return res.status(400).json({ error: 'Nombre, usuario, teléfono y cédula/RIF son obligatorios.' });
  }

  if (!['admin', 'reception', 'stylist'].includes(role)) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }

  const cleanUsername = username.trim().toLowerCase();
  if (cleanUsername !== existing.username) {
    const duplicate = await queryOne('SELECT id FROM users WHERE username = $1 AND id != $2', [cleanUsername, id]);
    if (duplicate) {
      return res.status(409).json({ error: 'Ese nombre de usuario ya está en uso.' });
    }
  }

  // Prevent disabling the last active admin
  if (existing.role === 'admin' && (Number(active) === 0 || role !== 'admin')) {
    const otherAdmins = await queryOne(
      "SELECT COUNT(*)::int AS count FROM users WHERE role = 'admin' AND active = 1 AND id != $1",
      [id]
    );
    if (otherAdmins.count === 0) {
      return res.status(400).json({ error: 'Debe haber al menos un Administrador activo.' });
    }
  }

  let updated;
  if (password && password.trim().length > 0) {
    const hash = bcrypt.hashSync(password, 10);
    updated = await queryOne(
      `UPDATE users SET name = $1, username = $2, phone = $3, doc_id = $4, role = $5, specialty = $6, color = $7, work_start = $8, work_end = $9, active = $10, password_hash = $11
       WHERE id = $12
       RETURNING id, name, username, phone, doc_id, role, specialty, color, work_start, work_end, active, created_at`,
      [name.trim(), cleanUsername, phone.trim(), doc_id.trim(), role, specialty.trim(), color, work_start, work_end, Number(active) ? 1 : 0, hash, id]
    );
  } else {
    updated = await queryOne(
      `UPDATE users SET name = $1, username = $2, phone = $3, doc_id = $4, role = $5, specialty = $6, color = $7, work_start = $8, work_end = $9, active = $10
       WHERE id = $11
       RETURNING id, name, username, phone, doc_id, role, specialty, color, work_start, work_end, active, created_at`,
      [name.trim(), cleanUsername, phone.trim(), doc_id.trim(), role, specialty.trim(), color, work_start, work_end, Number(active) ? 1 : 0, id]
    );
  }

  res.json({ user: updated });
});

export default router;
