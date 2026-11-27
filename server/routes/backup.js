import { Router } from 'express';
import { queryAll, queryOne } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/info', requireAuth, requireRoles('admin'), async (req, res) => {
  const [users, clients, appointments, invoices, calls] = await Promise.all([
    queryOne('SELECT COUNT(*)::int AS c FROM users'),
    queryOne('SELECT COUNT(*)::int AS c FROM clients'),
    queryOne('SELECT COUNT(*)::int AS c FROM appointments'),
    queryOne('SELECT COUNT(*)::int AS c FROM invoices'),
    queryOne('SELECT COUNT(*)::int AS c FROM calls')
  ]);

  res.json({
    fileName: 'Neon PostgreSQL (Nube)',
    sizeBytes: 0,
    lastModified: new Date().toISOString(),
    counts: {
      users: users.c,
      clients: clients.c,
      appointments: appointments.c,
      invoices: invoices.c,
      calls: calls.c
    }
  });
});

router.get('/download', requireAuth, requireRoles('admin'), async (req, res) => {
  try {
    const [users, services, clients, appointments, appointmentServices, settings, invoices, calls] = await Promise.all([
      queryAll('SELECT id, name, username, role, specialty, color, work_start, work_end, active, created_at FROM users ORDER BY id'),
      queryAll('SELECT * FROM services ORDER BY id'),
      queryAll('SELECT * FROM clients ORDER BY id'),
      queryAll('SELECT * FROM appointments ORDER BY id'),
      queryAll('SELECT * FROM appointment_services ORDER BY id'),
      queryAll('SELECT * FROM settings ORDER BY key'),
      queryAll('SELECT * FROM invoices ORDER BY id'),
      queryAll('SELECT * FROM calls ORDER BY id')
    ]);

    const dateStr = new Date().toISOString().slice(0, 10);
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        salon: 'Ricky Styles',
        tables: { users, services, clients, appointments, appointment_services: appointmentServices, settings, invoices, calls }
      },
      null,
      2
    );

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="ricky-styles-respaldo-${dateStr}.json"`);
    res.send(payload);
  } catch {
    res.status(500).json({ error: 'No se pudo generar la copia de seguridad.' });
  }
});

router.post('/restore', requireAuth, requireRoles('admin'), (req, res) => {
  res.status(400).json({
    error: 'La restauración directa de archivos SQLite no está disponible en la nube (Neon Postgres). Usa las copias de seguridad desde el panel de Neon.'
  });
});

export default router;
