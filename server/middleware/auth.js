import jwt from 'jsonwebtoken';
import { queryOne } from '../db.js';

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error('JWT_SECRET no está configurado en las variables de entorno');
  }
  return secret;
};

export function signToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role },
    getJwtSecret(),
    { expiresIn: '12h' }
  );
}

export async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Sesión no iniciada. Por favor ingresa tus credenciales.' });
  }
  try {
    const payload = jwt.verify(token, getJwtSecret());
    const user = await queryOne(
      'SELECT id, name, username, role, specialty, color, work_start, work_end, active FROM users WHERE id = $1',
      [payload.id]
    );
    if (!user || !user.active) {
      return res.status(401).json({ error: 'Usuario inactivo o no encontrado.' });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Tu sesión expiró. Vuelve a iniciar sesión.' });
  }
}

export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'No tienes permiso para realizar esta acción.' });
    }
    next();
  };
}
