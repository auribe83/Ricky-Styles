import { Router } from 'express';
import { queryOne, execute } from '../db.js';
import { requireAuth, requireRoles } from '../middleware/auth.js';

const router = Router();
const BCV_API_URL = 'https://ve.dolarapi.com/v1/dolares/oficial';
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 minutes

async function getSetting(key) {
  const row = await queryOne('SELECT value, updated_at FROM settings WHERE key = $1', [key]);
  return row ? row.value : null;
}

async function setSetting(key, value) {
  await execute(
    `INSERT INTO settings (key, value, updated_at)
     VALUES ($1, $2, to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
     ON CONFLICT(key) DO UPDATE SET
       value = EXCLUDED.value,
       updated_at = to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS')`,
    [key, String(value)]
  );
}

export async function getCurrentBcvRate(forceRefresh = false) {
  const cachedRate = Number((await getSetting('bcv_rate')) || 0);
  const cachedAt = await getSetting('bcv_fetched_at');
  const source = (await getSetting('bcv_source')) || 'BCV Oficial (DolarApi)';
  const manualOverride = (await getSetting('bcv_manual')) === '1';

  const isFresh = cachedAt && Date.now() - Number(cachedAt) < CACHE_TTL_MS;

  if (!forceRefresh && cachedRate > 0 && (isFresh || manualOverride)) {
    return {
      rate: cachedRate,
      source,
      updatedAt: (await getSetting('bcv_updated_at')) || new Date().toISOString(),
      isManual: manualOverride,
      cached: true
    };
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(BCV_API_URL, { signal: controller.signal });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const rate = Number(data.promedio ?? data.valor ?? data.precio ?? 0);

    if (rate > 0) {
      const updatedAt = data.fechaActualizacion || data.ultimaActualizacion || new Date().toISOString();
      await setSetting('bcv_rate', rate);
      await setSetting('bcv_updated_at', updatedAt);
      await setSetting('bcv_fetched_at', Date.now());
      await setSetting('bcv_source', 'BCV Oficial (ve.dolarapi.com)');
      await setSetting('bcv_manual', '0');

      return {
        rate,
        source: 'BCV Oficial (ve.dolarapi.com)',
        updatedAt,
        isManual: false,
        cached: false
      };
    }
  } catch {
    // Fallback to cached rate if offline
    if (cachedRate > 0) {
      return {
        rate: cachedRate,
        source: `${source} (Respaldo local)`,
        updatedAt: (await getSetting('bcv_updated_at')) || new Date().toISOString(),
        isManual: manualOverride,
        cached: true,
        offlineFallback: true
      };
    }
  }

  // Ultimate fallback if never fetched and offline
  const defaultRate = 45.0;
  await setSetting('bcv_rate', defaultRate);
  await setSetting('bcv_updated_at', new Date().toISOString());
  await setSetting('bcv_source', 'Tasa referencial inicial (sin conexión)');
  return {
    rate: defaultRate,
    source: 'Tasa referencial inicial (sin conexión)',
    updatedAt: new Date().toISOString(),
    isManual: false,
    cached: true,
    offlineFallback: true
  };
}

router.get('/rate', requireAuth, async (req, res) => {
  const force = req.query.refresh === '1';
  const info = await getCurrentBcvRate(force);
  res.json(info);
});

router.put('/rate', requireAuth, requireRoles('admin'), async (req, res) => {
  const rate = Number(req.body?.rate);
  if (!rate || rate <= 0) {
    return res.status(400).json({ error: 'Ingresa una tasa BCV válida mayor que 0.' });
  }
  const now = new Date().toISOString();
  await setSetting('bcv_rate', rate);
  await setSetting('bcv_updated_at', now);
  await setSetting('bcv_fetched_at', Date.now());
  await setSetting('bcv_source', 'Ajuste manual (Administrador)');
  await setSetting('bcv_manual', '1');

  res.json({
    rate,
    source: 'Ajuste manual (Administrador)',
    updatedAt: now,
    isManual: true,
    cached: false
  });
});

export default router;
