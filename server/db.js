import { Pool } from '@neondatabase/serverless';
import dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });
dotenv.config();

const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL no está configurada en las variables de entorno.');
}

const pool = new Pool({ connectionString });

let schemaPromise = null;

/**
 * Ensures all required PostgreSQL tables and indexes exist (idempotent).
 */
export async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          username TEXT NOT NULL UNIQUE,
          phone TEXT DEFAULT '',
          doc_id TEXT DEFAULT '',
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK(role IN ('admin', 'reception', 'stylist')),
          specialty TEXT DEFAULT '',
          color TEXT DEFAULT '#0071E3',
          work_start TEXT DEFAULT '09:00',
          work_end TEXT DEFAULT '20:00',
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS doc_id TEXT DEFAULT '';

        CREATE TABLE IF NOT EXISTS services (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT NOT NULL DEFAULT 'General',
          price_usd DOUBLE PRECISION NOT NULL,
          duration_min INTEGER NOT NULL DEFAULT 30,
          image_url TEXT DEFAULT '',
          active INTEGER NOT NULL DEFAULT 1,
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        ALTER TABLE services ADD COLUMN IF NOT EXISTS image_url TEXT DEFAULT '';

        ALTER TABLE users ADD COLUMN IF NOT EXISTS phone TEXT DEFAULT '';
        ALTER TABLE users ADD COLUMN IF NOT EXISTS doc_id TEXT DEFAULT '';

        CREATE TABLE IF NOT EXISTS clients (
          id SERIAL PRIMARY KEY,
          name TEXT NOT NULL,
          phone TEXT NOT NULL,
          doc_id TEXT DEFAULT '',
          email TEXT DEFAULT '',
          notes TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        CREATE TABLE IF NOT EXISTS appointments (
          id SERIAL PRIMARY KEY,
          client_id INTEGER NOT NULL REFERENCES clients(id),
          stylist_id INTEGER NOT NULL REFERENCES users(id),
          created_by INTEGER REFERENCES users(id),
          date TEXT NOT NULL,
          start_time TEXT NOT NULL,
          end_time TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('pending', 'confirmed', 'in_progress', 'completed', 'cancelled')),
          total_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
          bcv_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_ves DOUBLE PRECISION NOT NULL DEFAULT 0,
          payment_method TEXT DEFAULT '',
          paid INTEGER NOT NULL DEFAULT 0,
          booking_source TEXT NOT NULL DEFAULT 'Llamada telefónica',
          notes TEXT DEFAULT '',
          stylist_notes TEXT DEFAULT '',
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        CREATE TABLE IF NOT EXISTS appointment_services (
          id SERIAL PRIMARY KEY,
          appointment_id INTEGER NOT NULL REFERENCES appointments(id) ON DELETE CASCADE,
          service_id INTEGER NOT NULL REFERENCES services(id),
          service_name TEXT NOT NULL,
          price_usd DOUBLE PRECISION NOT NULL,
          duration_min INTEGER NOT NULL
        );

        CREATE TABLE IF NOT EXISTS settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        CREATE TABLE IF NOT EXISTS invoices (
          id SERIAL PRIMARY KEY,
          invoice_number TEXT NOT NULL UNIQUE,
          control_number TEXT NOT NULL DEFAULT '',
          issued_date TEXT NOT NULL DEFAULT '',
          issued_time TEXT NOT NULL DEFAULT '',
          appointment_id INTEGER REFERENCES appointments(id),
          client_id INTEGER NOT NULL REFERENCES clients(id),
          client_name TEXT NOT NULL,
          client_doc TEXT DEFAULT '',
          client_phone TEXT DEFAULT '',
          subtotal_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
          iva_rate DOUBLE PRECISION NOT NULL DEFAULT 16,
          iva_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
          igtf_rate DOUBLE PRECISION NOT NULL DEFAULT 0,
          igtf_usd DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_usd DOUBLE PRECISION NOT NULL,
          bcv_rate DOUBLE PRECISION NOT NULL,
          subtotal_ves DOUBLE PRECISION NOT NULL DEFAULT 0,
          iva_ves DOUBLE PRECISION NOT NULL DEFAULT 0,
          igtf_ves DOUBLE PRECISION NOT NULL DEFAULT 0,
          total_ves DOUBLE PRECISION NOT NULL,
          payment_method TEXT NOT NULL,
          payment_condition TEXT NOT NULL DEFAULT 'Contado',
          status TEXT NOT NULL DEFAULT 'paid',
          issued_by INTEGER REFERENCES users(id),
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igtf_rate DOUBLE PRECISION NOT NULL DEFAULT 0;
        ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igtf_usd DOUBLE PRECISION NOT NULL DEFAULT 0;
        ALTER TABLE invoices ADD COLUMN IF NOT EXISTS igtf_ves DOUBLE PRECISION NOT NULL DEFAULT 0;
        ALTER TABLE invoices ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'paid';

        CREATE TABLE IF NOT EXISTS calls (
          id SERIAL PRIMARY KEY,
          caller_name TEXT NOT NULL,
          phone TEXT NOT NULL,
          direction TEXT NOT NULL DEFAULT 'entrante' CHECK(direction IN ('entrante', 'saliente')),
          outcome TEXT NOT NULL DEFAULT 'Consulta de precios',
          notes TEXT DEFAULT '',
          attended_by INTEGER REFERENCES users(id),
          appointment_id INTEGER REFERENCES appointments(id),
          created_at TEXT NOT NULL DEFAULT (to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI:SS'))
        );

        CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
        CREATE INDEX IF NOT EXISTS idx_appointments_stylist_date ON appointments(stylist_id, date);
        CREATE INDEX IF NOT EXISTS idx_clients_phone ON clients(phone);
      `);
    })().catch((err) => {
      schemaPromise = null;
      throw err;
    });
  }
  return schemaPromise;
}

export async function queryAll(sql, params = []) {
  await ensureSchema();
  const { rows } = await pool.query(sql, params);
  return rows;
}

export async function queryOne(sql, params = []) {
  await ensureSchema();
  const { rows } = await pool.query(sql, params);
  return rows[0] || null;
}

export async function execute(sql, params = []) {
  await ensureSchema();
  return pool.query(sql, params);
}

export default pool;
