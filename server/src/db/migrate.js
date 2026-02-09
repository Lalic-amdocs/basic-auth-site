import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPath = path.join(__dirname, '..', '..', 'data', 'emails.db');
const dbPath = process.env.DATABASE_PATH || defaultPath;
const dir = path.dirname(dbPath);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

const SQL = await initSqlJs();
const db = existsSync(dbPath) ? new SQL.Database(readFileSync(dbPath)) : new SQL.Database();

db.run(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name TEXT,
    linked_email TEXT UNIQUE,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);
// Add linked_email to existing DBs (no-op if column exists)
try {
  db.run('ALTER TABLE users ADD COLUMN linked_email TEXT');
  db.run('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_linked_email ON users(linked_email) WHERE linked_email IS NOT NULL');
} catch (e) {
  if (!/duplicate column|already exists|index.*already exists/i.test(e.message)) throw e;
}

db.run(`
  CREATE TABLE IF NOT EXISTS emails (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    message_id TEXT NOT NULL UNIQUE,
    thread_id TEXT,
    sender TEXT NOT NULL,
    recipient TEXT,
    cc TEXT,
    bcc TEXT,
    reply_to TEXT,
    subject TEXT NOT NULL,
    body_plain TEXT,
    body_html TEXT,
    received_at TEXT NOT NULL,
    labels TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )
`);

db.run(`
  CREATE TABLE IF NOT EXISTS email_threads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    thread_id TEXT NOT NULL UNIQUE,
    subject TEXT NOT NULL,
    first_sender TEXT NOT NULL,
    first_body_plain TEXT,
    first_received_at TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    linked_email TEXT
  )
`);
try {
  db.run('ALTER TABLE email_threads ADD COLUMN linked_email TEXT');
} catch (e) {
  if (!/duplicate column/i.test(e.message)) throw e;
}

// Backfill: set thread_id from message_id where null (e.g. old seed data)
db.run(`UPDATE emails SET thread_id = message_id WHERE thread_id IS NULL OR trim(thread_id) = ''`);
// One thread row per distinct thread_id (from first message)
db.run(`
  INSERT OR IGNORE INTO email_threads (thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at)
  SELECT e.thread_id, e.subject, e.sender, e.body_plain, e.received_at, e.created_at, e.created_at
  FROM emails e
  WHERE e.id IN (SELECT MIN(id) FROM emails GROUP BY thread_id)
`);

const data = db.export();
writeFileSync(dbPath, Buffer.from(data));
db.close();
console.log('Database ready (users, emails, email_threads) at', dbPath);
