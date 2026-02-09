import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import initSqlJs from 'sql.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultPath = path.join(__dirname, '..', '..', 'data', 'emails.db');
const dbPath = process.env.DATABASE_PATH || defaultPath;
const dir = path.dirname(dbPath);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
if (!existsSync(dbPath)) {
  console.error('Run npm run db:migrate first to create the database and email_threads table.');
  process.exit(1);
}

const SQL = await initSqlJs();
const db = new SQL.Database(readFileSync(dbPath));

const insertThread = db.prepare(`
  INSERT OR IGNORE INTO email_threads (thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at)
  VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'))
`);
const insertMessage = db.prepare(`
  INSERT OR IGNORE INTO emails (message_id, thread_id, sender, recipient, cc, subject, body_plain, received_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?)
`);

const entries = [
  { message_id: 'seed-1', sender: 'alice@example.com', recipient: 'support@myapp.com', subject: 'Password reset request', body: 'I need to reset my password.', received_at: '2025-02-01T10:00:00Z' },
  { message_id: 'seed-2', sender: 'bob@company.com', recipient: 'support@myapp.com', subject: 'Billing question', body: 'Can you explain the charge from last month?', received_at: '2025-02-02T11:30:00Z' },
  { message_id: 'seed-3', sender: 'carol@mail.org', recipient: 'support@myapp.com', subject: 'Feature request: dark mode', body: 'It would be great to have a dark theme.', received_at: '2025-02-03T09:15:00Z' },
  { message_id: 'seed-4', sender: 'dave@startup.io', recipient: 'support@myapp.com', subject: 'API rate limit', body: 'We are hitting the rate limit. Can we get an increase?', received_at: '2025-02-04T14:00:00Z' },
  { message_id: 'seed-5', sender: 'eve@example.com', recipient: 'support@myapp.com', subject: 'Account locked', body: 'My account is locked after 3 failed attempts.', received_at: '2025-02-05T08:45:00Z' },
  { message_id: 'seed-6', sender: 'frank@corp.net', recipient: 'support@myapp.com', subject: 'Integration help', body: 'Need help connecting our SSO with your app.', received_at: '2025-02-05T16:20:00Z' },
  { message_id: 'seed-7', sender: 'grace@email.com', recipient: 'support@myapp.com', subject: 'Refund request', body: 'I would like to request a refund for order #7892.', received_at: '2025-02-06T07:00:00Z' },
  { message_id: 'seed-8', sender: 'henry@business.com', recipient: 'support@myapp.com', subject: 'Export data', body: 'How do I export all my data in CSV format?', received_at: '2025-02-06T10:30:00Z' },
  { message_id: 'seed-9', sender: 'ivy@domain.co', recipient: 'support@myapp.com', subject: 'Mobile app crash', body: 'The app crashes when I open the reports screen.', received_at: '2025-02-06T12:00:00Z' },
  { message_id: 'seed-10', sender: 'jack@client.com', recipient: 'support@myapp.com', subject: 'Contract renewal', body: 'We would like to renew our enterprise contract.', received_at: '2025-02-06T15:45:00Z' },
];

// Replies: same thread_id, new message_id; only inserted into emails (no new thread row)
const replies = [
  { message_id: 'seed-1-reply-1', thread_id: 'seed-1', sender: 'support@myapp.com', subject: 'Re: Password reset request', body: 'We’ve sent a reset link to your email. It expires in 1 hour.', received_at: '2025-02-01T10:15:00Z' },
  { message_id: 'seed-1-reply-2', thread_id: 'seed-1', sender: 'alice@example.com', subject: 'Re: Password reset request', body: 'Got it, thanks!', received_at: '2025-02-01T11:00:00Z' },
  { message_id: 'seed-2-reply-1', thread_id: 'seed-2', sender: 'support@myapp.com', subject: 'Re: Billing question', body: 'The charge was for your annual plan renewal on Jan 15. See your invoice in Settings → Billing.', received_at: '2025-02-02T14:00:00Z' },
  { message_id: 'seed-2-reply-2', thread_id: 'seed-2', sender: 'bob@company.com', subject: 'Re: Billing question', body: 'Found it. Thanks for the quick response.', received_at: '2025-02-02T15:30:00Z' },
  { message_id: 'seed-7-reply-1', thread_id: 'seed-7', sender: 'support@myapp.com', subject: 'Re: Refund request', body: 'We’ve processed your refund for order #7892. It should appear in 5–10 business days.', received_at: '2025-02-06T09:00:00Z' },
];

for (const e of entries) {
  const threadId = e.message_id;
  insertThread.run([threadId, e.subject, e.sender, e.body, e.received_at]);
  insertMessage.run([e.message_id, threadId, e.sender, e.recipient, null, e.subject, e.body, e.received_at]);
}

const updateThreadUpdatedAt = db.prepare('UPDATE email_threads SET updated_at = ? WHERE thread_id = ?');
for (const r of replies) {
  insertMessage.run([r.message_id, r.thread_id, r.sender, null, null, r.subject, r.body, r.received_at]);
  updateThreadUpdatedAt.run([r.received_at, r.thread_id]);
}
updateThreadUpdatedAt.free();

insertThread.free();
insertMessage.free();

const data = db.export();
writeFileSync(dbPath, Buffer.from(data));
db.close();
console.log('Seeded 10 email threads (5 replies on 3 threads) into', dbPath);
