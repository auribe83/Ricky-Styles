import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config();

const dbPath = path.resolve(process.cwd(), process.env.DB_PATH || './ricky_styles.db');
const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role TEXT NOT NULL CHECK(role IN ('admin', 'reception', 'stylist')),
    specialty TEXT DEFAULT '',
    color TEXT DEFAULT '#0071E3',
    work_start TEXT DEFAULT '09:00',
    work_end TEXT DEFAULT '20:00',
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'General',
    price_usd REAL NOT NULL,
    duration_min INTEGER NOT NULL DEFAULT 30,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    email TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS appointments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL,
    stylist_id INTEGER NOT NULL,
    created_by INTEGER,
    date TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'confirmed' CHECK(status IN ('pending', 'confirmed', 'in_progress', 'completed', 'cancelled')),
    total_usd REAL NOT NULL DEFAULT 0,
    bcv_rate REAL NOT NULL DEFAULT 0,
    total_ves REAL NOT NULL DEFAULT 0,
    payment_method TEXT DEFAULT '',
    paid INTEGER NOT NULL DEFAULT 0,
    booking_source TEXT NOT NULL DEFAULT 'Llamada telefónica',
    notes TEXT DEFAULT '',
    stylist_notes TEXT DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (client_id) REFERENCES clients(id),
    FOREIGN KEY (stylist_id) REFERENCES users(id),
    FOREIGN KEY (created_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS appointment_services (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    appointment_id INTEGER NOT NULL,
    service_id INTEGER NOT NULL,
    service_name TEXT NOT NULL,
    price_usd REAL NOT NULL,
    duration_min INTEGER NOT NULL,
    FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE,
    FOREIGN KEY (service_id) REFERENCES services(id)
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    invoice_number TEXT NOT NULL UNIQUE,
    appointment_id INTEGER,
    client_id INTEGER NOT NULL,
    client_name TEXT NOT NULL,
    client_doc TEXT DEFAULT '',
    client_phone TEXT DEFAULT '',
    total_usd REAL NOT NULL,
    bcv_rate REAL NOT NULL,
    total_ves REAL NOT NULL,
    payment_method TEXT NOT NULL,
    issued_by INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (appointment_id) REFERENCES appointments(id),
    FOREIGN KEY (client_id) REFERENCES clients(id),
    FOREIGN KEY (issued_by) REFERENCES users(id)
  );

  CREATE TABLE IF NOT EXISTS calls (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    caller_name TEXT NOT NULL,
    phone TEXT NOT NULL,
    direction TEXT NOT NULL DEFAULT 'entrante' CHECK(direction IN ('entrante', 'saliente')),
    outcome TEXT NOT NULL DEFAULT 'Consulta de precios',
    notes TEXT DEFAULT '',
    attended_by INTEGER,
    appointment_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (attended_by) REFERENCES users(id),
    FOREIGN KEY (appointment_id) REFERENCES appointments(id)
  );

  CREATE INDEX IF NOT EXISTS idx_appointments_date ON appointments(date);
  CREATE INDEX IF NOT EXISTS idx_appointments_stylist_date ON appointments(stylist_id, date);
  CREATE INDEX IF NOT EXISTS idx_clients_phone ON clients(phone);
`);

// Safe migration for existing databases without booking_source
const apptColumns = db.prepare("PRAGMA table_info(appointments)").all();
if (!apptColumns.some((c) => c.name === 'booking_source')) {
  db.exec("ALTER TABLE appointments ADD COLUMN booking_source TEXT NOT NULL DEFAULT 'Llamada telefónica';");
}

// Safe migration for SENIAT SNAT/2026/00093 invoice fields
const invColumns = db.prepare("PRAGMA table_info(invoices)").all().map((c) => c.name);
const invMigrations = [
  ['control_number', "TEXT NOT NULL DEFAULT ''"],
  ['issued_date', "TEXT NOT NULL DEFAULT ''"],
  ['issued_time', "TEXT NOT NULL DEFAULT ''"],
  ['subtotal_usd', 'REAL NOT NULL DEFAULT 0'],
  ['iva_rate', 'REAL NOT NULL DEFAULT 16'],
  ['iva_usd', 'REAL NOT NULL DEFAULT 0'],
  ['subtotal_ves', 'REAL NOT NULL DEFAULT 0'],
  ['iva_ves', 'REAL NOT NULL DEFAULT 0'],
  ['payment_condition', "TEXT NOT NULL DEFAULT 'Contado'"]
];
for (const [col, def] of invMigrations) {
  if (!invColumns.includes(col)) {
    db.exec(`ALTER TABLE invoices ADD COLUMN ${col} ${def};`);
  }
}

// Safe migration for client doc_id (Cédula / RIF)
const clientColumns = db.prepare("PRAGMA table_info(clients)").all().map((c) => c.name);
if (!clientColumns.includes('doc_id')) {
  db.exec("ALTER TABLE clients ADD COLUMN doc_id TEXT DEFAULT '';");
}

export default db;
