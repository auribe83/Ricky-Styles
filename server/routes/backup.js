import express, { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import db from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();

router.get('/info', requireAuth, requireRoles('admin'), (req, res) => {
  const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './ricky_styles.db');
  const stats = fs.existsSync(dbPath) ? fs.statSync(dbPath) : null;
  const counts = {
    users: db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
    clients: db.prepare('SELECT COUNT(*) AS c FROM clients').get().c,
    appointments: db.prepare('SELECT COUNT(*) AS c FROM appointments').get().c,
    invoices: db.prepare('SELECT COUNT(*) AS c FROM invoices').get().c,
    calls: db.prepare('SELECT COUNT(*) AS c FROM calls').get().c
  };
  res.json({
    fileName: path.basename(dbPath),
    sizeBytes: stats ? stats.size : 0,
    lastModified: stats ? stats.mtime : null,
    counts
  });
});

router.get('/download', requireAuth, requireRoles('admin'), (req, res) => {
  const tmpFile = path.join(os.tmpdir(), `ricky-styles-backup-${Date.now()}.db`);
  try {
    db.exec(`VACUUM INTO '${tmpFile.replace(/'/g, "''")}'`);
    const dateStr = new Date().toISOString().slice(0, 10);
    res.download(tmpFile, `ricky-styles-respaldo-${dateStr}.db`, () => {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    });
  } catch (err) {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    res.status(500).json({ error: 'No se pudo generar la copia de seguridad.' });
  }
});

router.post(
  '/restore',
  requireAuth,
  requireRoles('admin'),
  express.raw({ type: 'application/octet-stream', limit: '50mb' }),
  (req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf.subarray(0, 15).toString('utf8') !== 'SQLite format 3') {
      return res.status(400).json({ error: 'El archivo seleccionado no es una base de datos SQLite válida.' });
    }

    const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './ricky_styles.db');
    const preRestorePath = `${dbPath}.antes-de-restaurar-${Date.now()}.bak`;
    if (fs.existsSync(dbPath)) {
      fs.copyFileSync(dbPath, preRestorePath);
    }

    // Write uploaded backup over main db file after checkpoint
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');
    fs.writeFileSync(dbPath, buf);

    res.json({
      ok: true,
      message: 'Copia de seguridad restaurada correctamente. Recarga la aplicación para ver los datos restaurados.'
    });
  }
);

export default router;
