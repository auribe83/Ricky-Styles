import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import './db.js';
import authRoutes from './routes/auth.js';
import bcvRoutes from './routes/bcv.js';
import usersRoutes from './routes/users.js';
import servicesRoutes from './routes/services.js';
import clientsRoutes from './routes/clients.js';
import appointmentsRoutes from './routes/appointments.js';
import invoicesRoutes from './routes/invoices.js';
import callsRoutes from './routes/calls.js';
import backupRoutes from './routes/backup.js';
import botRoutes from './routes/bot.js';

dotenv.config({ path: '.env.local' });
dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

app.use(cors());
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ ok: true, salon: 'Ricky Styles', timezone: 'America/Caracas' });
});

app.use('/api/auth', authRoutes);
app.use('/api/bcv', bcvRoutes);
app.use('/api/users', usersRoutes);
app.use('/api/services', servicesRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/appointments', appointmentsRoutes);
app.use('/api/invoices', invoicesRoutes);
app.use('/api/calls', callsRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/bot', botRoutes);

// Serve built frontend in local production
if (!process.env.VERCEL) {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distDir = path.resolve(__dirname, '../client/dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (req, res) => {
      if (!req.path.startsWith('/api')) {
        res.sendFile(path.join(distDir, 'index.html'));
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Ricky Styles servidor activo en http://localhost:${PORT} (red local: http://${HOST}:${PORT})`);
  });
}

export default app;
