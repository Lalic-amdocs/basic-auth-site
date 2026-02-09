import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPath = path.join(__dirname, '..', '..', 'data', 'emails.db');
const dbPath = process.env.DATABASE_PATH || defaultPath;
const dir = path.dirname(dbPath);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });

let _db = null;

const dbPromise = initSqlJs().then((SQL) => {
  if (existsSync(dbPath)) {
    const buf = readFileSync(dbPath);
    _db = new SQL.Database(buf);
  } else {
    _db = new SQL.Database();
  }
  return _db;
});

/** Call at app startup. Must await before using db.run / db.get / db.all / emails.insert */
export function getDatabase() {
  return dbPromise;
}

/** Persist database to disk. Called automatically after run() and insert(). */
export function saveDatabase() {
  if (!_db) return;
  const data = _db.export();
  writeFileSync(dbPath, Buffer.from(data));
}

/** Use after await getDatabase(). run/get/all persist changes to disk. */
export const db = {
  run(sql, params = []) {
    if (!_db) throw new Error('DB not ready. Await getDatabase() first.');
    _db.run(sql, params);
    saveDatabase();
  },
  get(sql, params = []) {
    if (!_db) throw new Error('DB not ready. Await getDatabase() first.');
    const stmt = _db.prepare(sql);
    stmt.bind(params);
    const row = stmt.step() ? stmt.getAsObject() : null;
    stmt.free();
    return row;
  },
  all(sql, params = []) {
    if (!_db) throw new Error('DB not ready. Await getDatabase() first.');
    const stmt = _db.prepare(sql);
    stmt.bind(params);
    const rows = [];
    while (stmt.step()) rows.push(stmt.getAsObject());
    stmt.free();
    return rows;
  },
  exec(sql) {
    if (!_db) throw new Error('DB not ready. Await getDatabase() first.');
    _db.run(sql);
    saveDatabase();
  },
};

// Resolve promise so _db is set when getDatabase() is awaited
dbPromise.then((d) => {
  _db = d;
});

/** Insert a message into the emails table (one row per message; thread_id ties replies to same thread). Await getDatabase() before first use. */
export const emails = {
  async insertMessage(values) {
    await dbPromise;
    const stmt = _db.prepare(`
      INSERT INTO emails (message_id, thread_id, sender, recipient, cc, bcc, reply_to, subject, body_plain, body_html, received_at, labels)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run([
      values.messageId,
      values.threadId ?? null,
      values.sender,
      values.recipient ?? null,
      values.cc ?? null,
      values.bcc ?? null,
      values.replyTo ?? null,
      values.subject,
      values.bodyPlain ?? null,
      values.bodyHtml ?? null,
      values.receivedAt,
      values.labels ?? null,
    ]);
    stmt.free();
    saveDatabase();
  },
};
