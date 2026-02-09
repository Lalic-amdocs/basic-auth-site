import Fastify from 'fastify';
import cors from '@fastify/cors';
import jwt from '@fastify/jwt';
import fastifyStatic from '@fastify/static';
import path from 'path';
import { fileURLToPath } from 'url';
import { readFileSync, existsSync } from 'fs';
import bcrypt from 'bcrypt';
import { getDatabase, db, emails } from './db/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const app = Fastify({ logger: true });

app.register(cors, { origin: true, credentials: true });
app.register(jwt, { secret: process.env.JWT_SECRET || 'change-me-in-production' });

// Register
app.post('/api/register', async (request, reply) => {
  const { email, password, name } = request.body || {};
  if (!email || !password) {
    return reply.status(400).send({ error: 'Email and password required' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = db.get('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
  if (existing) {
    return reply.status(409).send({ error: 'Email already registered' });
  }
  const passwordHash = await bcrypt.hash(String(password), 10);
  const displayName = (name && String(name).trim()) || normalizedEmail;
  db.run('INSERT INTO users (email, password_hash, name) VALUES (?, ?, ?)', [normalizedEmail, passwordHash, displayName]);
  const token = app.jwt.sign({ email: normalizedEmail });
  return reply.send({ token, user: { email: normalizedEmail, name: displayName, linkedEmail: null } });
});

// Login
app.post('/api/login', async (request, reply) => {
  const { email, password } = request.body || {};
  if (!email || !password) {
    return reply.status(400).send({ error: 'Email and password required' });
  }
  const normalizedEmail = String(email).trim().toLowerCase();
  const user = db.get('SELECT email, password_hash, name, linked_email FROM users WHERE email = ?', [normalizedEmail]);
  if (!user) {
    return reply.status(401).send({ error: 'Invalid email or password' });
  }
  const ok = await bcrypt.compare(String(password), user.password_hash);
  if (!ok) {
    return reply.status(401).send({ error: 'Invalid email or password' });
  }
  const token = app.jwt.sign({ email: user.email });
  return reply.send({
    token,
    user: {
      email: user.email,
      name: user.name || user.email,
      linkedEmail: user.linked_email || null,
    },
  });
});

// Protected: me
app.decorate('authenticate', async function (request, reply) {
  try {
    await request.jwtVerify();
  } catch (err) {
    return reply.status(401).send({ error: 'Unauthorized' });
  }
});

app.get('/api/me', { preHandler: [app.authenticate] }, async (request) => {
  const user = db.get('SELECT email, name, linked_email FROM users WHERE email = ?', [request.user.email]);
  if (!user) return { user: null };
  return {
    user: {
      email: user.email,
      name: user.name || user.email,
      linkedEmail: user.linked_email || null,
    },
  };
});

// Update profile (e.g. linked email). Linked email is unique app-wide; can only be linked to one account.
app.patch('/api/me', { preHandler: [app.authenticate] }, async (request, reply) => {
  const body = request.body || {};
  const linkedEmailRaw = body.linkedEmail ?? body.linked_email;
  const normalizedLinked = linkedEmailRaw === '' || linkedEmailRaw == null
    ? null
    : String(linkedEmailRaw).trim().toLowerCase();
  if (normalizedLinked === null) {
    db.run('UPDATE users SET linked_email = ? WHERE email = ?', [null, request.user.email]);
    const user = db.get('SELECT email, name, linked_email FROM users WHERE email = ?', [request.user.email]);
    return reply.send({
      user: {
        email: user.email,
        name: user.name || user.email,
        linkedEmail: null,
      },
    });
  }
  const other = db.get('SELECT id FROM users WHERE linked_email = ? AND email != ?', [normalizedLinked, request.user.email]);
  if (other) {
    return reply.status(409).send({ error: 'This email is already linked to another account.' });
  }
  try {
    db.run('UPDATE users SET linked_email = ? WHERE email = ?', [normalizedLinked, request.user.email]);
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE constraint failed')) {
      return reply.status(409).send({ error: 'This email is already linked to another account.' });
    }
    throw err;
  }
  const user = db.get('SELECT email, name, linked_email FROM users WHERE email = ?', [request.user.email]);
  return reply.send({
    user: {
      email: user.email,
      name: user.name || user.email,
      linkedEmail: user.linked_email || null,
    },
  });
});

// Emails (protected) — list threads for current user's linked inbox (or legacy threads if no linked email)
app.get('/api/emails', { preHandler: [app.authenticate] }, async (request, reply) => {
  try {
    const user = db.get('SELECT linked_email FROM users WHERE email = ?', [request.user.email]);
    const linkedEmail = user?.linked_email?.trim().toLowerCase() || null;
    const rows = linkedEmail
      ? db.all(
          `SELECT id, thread_id, subject, first_sender AS sender, first_body_plain AS body_plain, first_received_at AS received_at, created_at, updated_at
           FROM email_threads WHERE linked_email = ? ORDER BY updated_at DESC LIMIT 100`,
          [linkedEmail]
        )
      : db.all(
          `SELECT id, thread_id, subject, first_sender AS sender, first_body_plain AS body_plain, first_received_at AS received_at, created_at, updated_at
           FROM email_threads WHERE linked_email IS NULL ORDER BY updated_at DESC LIMIT 100`
        );
    return reply.send({ emails: rows });
  } catch (err) {
    app.log.error(err);
    return reply.status(500).send({ error: 'Failed to list emails' });
  }
});

// Single thread with all messages (for conversation view)
app.get('/api/emails/threads/:id', { preHandler: [app.authenticate] }, async (request, reply) => {
  const id = request.params.id;
  const user = db.get('SELECT linked_email FROM users WHERE email = ?', [request.user.email]);
  const linkedEmail = user?.linked_email?.trim().toLowerCase() || null;
  const thread = linkedEmail
    ? db.get('SELECT id, thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at FROM email_threads WHERE id = ? AND linked_email = ?', [id, linkedEmail])
    : db.get('SELECT id, thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at FROM email_threads WHERE id = ? AND linked_email IS NULL', [id]);
  if (!thread) {
    return reply.status(404).send({ error: 'Thread not found' });
  }
  const messages = db.all(
    'SELECT id, message_id, sender, subject, body_plain, received_at FROM emails WHERE thread_id = ? ORDER BY received_at ASC',
    [thread.thread_id]
  );
  return reply.send({ thread, messages });
});

app.post('/api/emails', { preHandler: [app.authenticate] }, async (request, reply) => {
  const body = request.body || {};
  const messageId = body.messageId ?? body.message_id;
  const sender = body.sender ?? body.from;
  const subject = body.subject ?? '';
  const receivedAt = body.receivedAt ?? body.received_at ?? new Date().toISOString();
  if (!messageId || !sender) {
    return reply.status(400).send({ error: 'messageId and sender required' });
  }
  const threadId = (body.threadId ?? body.thread_id ?? messageId) ? String(body.threadId ?? body.thread_id ?? messageId).trim() : null;
  const effectiveThreadId = threadId || messageId;

  try {
    const existingThread = db.get('SELECT id, thread_id FROM email_threads WHERE thread_id = ?', [effectiveThreadId]);
    if (existingThread) {
      // Reply (or another message in same thread): add message only, do not create new thread entry
      await emails.insertMessage({
        messageId: String(messageId),
        threadId: effectiveThreadId,
        sender: String(sender),
        recipient: body.recipient ?? body.to ?? null,
        cc: body.cc ?? null,
        bcc: body.bcc ?? null,
        replyTo: body.replyTo ?? body.reply_to ?? null,
        subject: String(subject),
        bodyPlain: body.bodyPlain ?? body.body_plain ?? null,
        bodyHtml: body.bodyHtml ?? body.body_html ?? null,
        receivedAt: String(receivedAt),
        labels: body.labels ?? null,
      });
      db.run('UPDATE email_threads SET updated_at = ? WHERE thread_id = ?', [receivedAt, effectiveThreadId]);
    } else {
      // New thread: create thread row and first message
      const user = db.get('SELECT linked_email FROM users WHERE email = ?', [request.user.email]);
      const linkedEmail = user?.linked_email?.trim().toLowerCase() || null;
      db.run(
        `INSERT INTO email_threads (thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at, linked_email)
         VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'), ?)`,
        [effectiveThreadId, subject, sender, body.bodyPlain ?? body.body_plain ?? null, receivedAt, linkedEmail]
      );
      await emails.insertMessage({
        messageId: String(messageId),
        threadId: effectiveThreadId,
        sender: String(sender),
        recipient: body.recipient ?? body.to ?? null,
        cc: body.cc ?? null,
        bcc: body.bcc ?? null,
        replyTo: body.replyTo ?? body.reply_to ?? null,
        subject: String(subject),
        bodyPlain: body.bodyPlain ?? body.body_plain ?? null,
        bodyHtml: body.bodyHtml ?? body.body_html ?? null,
        receivedAt: String(receivedAt),
        labels: body.labels ?? null,
      });
    }
    const thread = db.get('SELECT * FROM email_threads WHERE thread_id = ?', [effectiveThreadId]);
    return reply.status(201).send(thread);
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE constraint failed')) {
      return reply.status(409).send({ error: 'Email already stored' });
    }
    app.log.error(err);
    return reply.status(500).send({ error: 'Failed to store email' });
  }
});

// Inbound email webhook: called when the linked company email receives an email (e.g. from SendGrid, Mailgun, or your mail server)
// Set WEBHOOK_SECRET in env and send it as X-Webhook-Secret header or Authorization: Bearer <secret>
app.post('/api/webhooks/inbound-email', async (request, reply) => {
  const secret = request.headers['x-webhook-secret'] || (request.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const expected = process.env.WEBHOOK_SECRET;
  if (expected && secret !== expected) {
    return reply.status(401).send({ error: 'Invalid or missing webhook secret' });
  }
  const body = request.body || {};
  const toRaw = body.to ?? body.recipient ?? body['recipient-email'];
  const to = (toRaw && String(toRaw).trim().toLowerCase()) || null;
  if (!to) {
    return reply.status(400).send({ error: 'Missing "to" or "recipient" (inbox address)' });
  }
  const user = db.get('SELECT email FROM users WHERE linked_email = ?', [to]);
  if (!user) {
    app.log.info({ to }, 'Webhook: no user with this linked email, ignoring');
    return reply.status(200).send({ ok: true, message: 'No linked account for this address' });
  }
  const from = body.from ?? body.sender ?? body.from_email ?? '';
  const subject = body.subject ?? '';
  const bodyPlain = body.body_plain ?? body.body ?? body.text ?? body.plain ?? '';
  const bodyHtml = body.body_html ?? body.html ?? null;
  const messageId = body.message_id ?? body.messageId ?? body.id ?? `webhook-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  const threadId = (body.thread_id ?? body.threadId ?? body['In-Reply-To'] ?? body['References'] ?? messageId) ? String(body.thread_id ?? body.threadId ?? body['In-Reply-To'] ?? body['References'] ?? messageId).trim() : null;
  const effectiveThreadId = threadId || messageId;
  const receivedAt = body.received_at ?? body.receivedAt ?? body.date ?? new Date().toISOString();

  try {
    const existingThread = db.get('SELECT id, thread_id FROM email_threads WHERE thread_id = ? AND linked_email = ?', [effectiveThreadId, to]);
    if (existingThread) {
      await emails.insertMessage({
        messageId: String(messageId),
        threadId: effectiveThreadId,
        sender: String(from),
        recipient: to,
        cc: body.cc ?? null,
        bcc: body.bcc ?? null,
        replyTo: body.reply_to ?? body.replyTo ?? null,
        subject: String(subject),
        bodyPlain: bodyPlain || null,
        bodyHtml: bodyHtml || null,
        receivedAt: String(receivedAt),
        labels: body.labels ?? null,
      });
      db.run('UPDATE email_threads SET updated_at = ? WHERE thread_id = ? AND linked_email = ?', [receivedAt, effectiveThreadId, to]);
    } else {
      db.run(
        `INSERT INTO email_threads (thread_id, subject, first_sender, first_body_plain, first_received_at, created_at, updated_at, linked_email)
         VALUES (?, ?, ?, ?, ?, datetime('now'), datetime('now'), ?)`,
        [effectiveThreadId, subject, from, bodyPlain || null, receivedAt, to]
      );
      await emails.insertMessage({
        messageId: String(messageId),
        threadId: effectiveThreadId,
        sender: String(from),
        recipient: to,
        cc: body.cc ?? null,
        bcc: body.bcc ?? null,
        replyTo: body.reply_to ?? body.replyTo ?? null,
        subject: String(subject),
        bodyPlain: bodyPlain || null,
        bodyHtml: bodyHtml || null,
        receivedAt: String(receivedAt),
        labels: body.labels ?? null,
      });
    }
    const thread = db.get('SELECT * FROM email_threads WHERE thread_id = ? AND linked_email = ?', [effectiveThreadId, to]);
    return reply.status(201).send({ ok: true, threadId: thread?.id, thread_id: thread?.thread_id });
  } catch (err) {
    if (err.message && err.message.includes('UNIQUE constraint failed')) {
      return reply.status(200).send({ ok: true, message: 'Already stored' });
    }
    app.log.error(err);
    return reply.status(500).send({ error: 'Failed to store inbound email' });
  }
});

// Serve frontend: GET / serves index.html (must be before static)
const publicDir = path.join(__dirname, '../../public');
app.get('/', (request, reply) => {
  const indexPath = path.join(publicDir, 'index.html');
  if (!existsSync(indexPath)) {
    return reply.status(404).type('application/json').send({ message: 'index.html not found', error: 'Not Found', statusCode: 404 });
  }
  return reply.type('text/html').send(readFileSync(indexPath, 'utf8'));
});
app.register(fastifyStatic, {
  root: publicDir,
  prefix: '/',
});

const port = Number(process.env.PORT) || 4000;
const host = process.env.HOST || '0.0.0.0';

await getDatabase();
await app.listen({ port, host });
console.log(`Server: http://${host}:${port}`);
