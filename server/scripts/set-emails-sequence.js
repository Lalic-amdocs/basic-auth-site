/**
 * Set the next auto-increment id for the emails table.
 * Usage: node scripts/set-emails-sequence.js [nextId]
 * Default nextId: 10000 (so next insert gets id 10000, then 10001, ...)
 */
import { readFileSync, writeFileSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPath = path.join(__dirname, '..', 'data', 'emails.db');
const dbPath = process.env.DATABASE_PATH || defaultPath;
const nextId = parseInt(process.argv[2], 10) || 10000;
const seq = nextId - 1;

if (!existsSync(dbPath)) {
  console.error('Database not found at', dbPath);
  process.exit(1);
}

const SQL = await initSqlJs();
const db = new SQL.Database(readFileSync(dbPath));

db.run('INSERT OR REPLACE INTO sqlite_sequence (name, seq) VALUES (?, ?)', ['emails', seq]);

const data = db.export();
writeFileSync(dbPath, Buffer.from(data));
db.close();

console.log(`Next emails id will be ${nextId} (sequence set to ${seq}).`);
