import { Router } from 'express';
import bcrypt from 'bcryptjs';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

// Public list of active stylists (needed for agenda & booking dropdowns)
router.get('/stylists', requireAuth, (req, res) => {
  const stylists = db.prepare(
    "SELECT id, name, username, role, specialty, color, work_start, work_end, active FROM users WHERE role = 'stylist' AND active = 1 ORDER BY name ASC"
  ).all();
  res.json({ stylists });
});

// Admin: list all users
router.get('/', requireAuth, requireRoles('admin'), (req, res) => {
  const users = db.prepare(
    'SELECT id, name, username, role, specialty, color, work_start, work_end, active, created_at FROM users ORDER BY role ASC, name ASC'
  ).all();
  res.json({ users });
});

// Admin: create user
router.post('/', requireAuth, requireRoles('admin'), (req, res) => {
  const { name, username, password, role, specialty = '', color = '#0071E3', work_start = '09:00', work_end = '20:00' } = req.body || {};

  if (!name || !username || !password || !role) {
    return res.status(400).json({ error: 'Nombre, usuario, contraseña y perfil son obligatorios.' });
  }
  if (!['admin', 'reception', 'stylist'].includes(role)) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }

  const cleanUsername = username.trim().toLowerCase();
  const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(cleanUsername);
  if (exists) {
    return res.status(409).json({ error: 'Ese nombre de usuario ya existe.' });
  }

  const hash = bcrypt.hashSync(password, 10);
  const result = db.prepare(`
    INSERT INTO users (name, username, password_hash, role, specialty, color, work_start, work_end)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(name.trim(), cleanUsername, hash, role, specialty.trim(), color, work_start, work_end);

  const created = db.prepare(
    'SELECT id, name, username, role, specialty, color, work_start, work_end, active, created_at FROM users WHERE id = ?'
  ).get(result.lastInsertRowid);

  res.status(201).json({ user: created });
});

// Admin: update user
router.put('/:id', requireAuth, requireRoles('admin'), (req, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
  if (!existing) {
    return res.status(404).json({ error: 'Usuario no encontrado.' });
  }

  const {
    name = existing.name,
    role = existing.role,
    specialty = existing.specialty,
    color = existing.color,
    work_start = existing.work_start,
    work_end = existing.work_end,
    active = existing.active,
    password
  } = req.body || {};

  if (!['admin', 'reception', 'stylist'].includes(role)) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }

  // Prevent disabling the last active admin
  if (existing.role === 'admin' && (Number(active) === 0 || role !== 'admin')) {
    const otherAdmins = db.prepare("SELECT COUNT(*) as count FROM users WHERE role = 'admin' AND active = 1 AND id != ?").get(id);
    if (otherAdmins.count === 0) {
      return res.status(400).json({ error: 'Debe haber al menos un Administrador activo.' });
    }
  }

  if (password && password.trim().length > 0) {
    const hash = bcrypt.hashSync(password, 10);
    db.prepare(`
      UPDATE users SET name = ?, role = ?, specialty = ?, color = ?, work_start = ?, work_end = ?, active = ?, password_hash = ?
      WHERE id = ?
    `).run(name.trim(), role, specialty.trim(), color, work_start, work_end, Number(active) ? 1 : 0, hash, id);
  } else {
    db.prepare(`
      UPDATE users SET name = ?, role = ?, specialty = ?, color = ?, work_start = ?, work_end = ?, active = ?
      WHERE id = ?
    `).run(name.trim(), role, specialty.trim(), color, work_start, work_end, Number(active) ? 1 : 0, id);
  }

  const updated = db.prepare(
    'SELECT id, name, username, role, specialty, color, work_start, work_end, active, created_at FROM users WHERE id = ?'
  ).get(id);
  res.json({ user: updated });
});

export default router;
