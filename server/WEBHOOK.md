# Inbound email webhook

When your **linked company email** receives an email, your provider can POST to this webhook so the message appears in the app.

## Endpoint

```
POST /api/webhooks/inbound-email
Content-Type: application/json
```

## Security

Set `WEBHOOK_SECRET` in the environment. Callers must send one of:

- **Header:** `X-Webhook-Secret: <your-secret>`
- **Header:** `Authorization: Bearer <your-secret>`

If `WEBHOOK_SECRET` is not set (e.g. local dev), any request is accepted.

## Payload (JSON)

The handler accepts common field names so you can adapt to your provider (SendGrid, Mailgun, Resend, etc.):

| Purpose        | Accepted keys (first wins) |
|----------------|----------------------------|
| Inbox address  | `to`, `recipient`, `recipient-email` |
| Sender         | `from`, `sender`, `from_email` |
| Subject        | `subject` |
| Plain body     | `body_plain`, `body`, `text`, `plain` |
| HTML body      | `body_html`, `html` |
| Message ID     | `message_id`, `messageId`, `id` (or auto-generated) |
| Thread / reply | `thread_id`, `threadId`, `In-Reply-To`, `References` |
| Date           | `received_at`, `receivedAt`, `date` (default: now) |

**Required:** `to` (or `recipient`) must be the address that received the email. It is matched to a user’s **linked email** in the app. If no user has that address as linked email, the request is ignored with 200.

**Example minimal body:**

```json
{
  "to": "support@mycompany.com",
  "from": "customer@example.com",
  "subject": "Help request",
  "body_plain": "I need help with my order."
}
```

## Behavior

1. Request is checked for `WEBHOOK_SECRET` (if set).
2. `to` is normalized and the user with that **linked email** is looked up.
3. If none: respond `200` with `{ ok: true, message: "No linked account for this address" }`.
4. If found: create or update a thread and insert the message (same as in-app threads), with `linked_email` set to `to`.
5. Response: `201` with `{ ok: true, threadId, thread_id }` or `200` if the message was already stored.

## Run migration

After pulling these changes, run:

```bash
npm run db:migrate
```

This adds the `linked_email` column to `email_threads` so threads are scoped to the inbox (and to the user who linked that email).

## Provider-specific mapping

- **SendGrid Inbound Parse:** map `envelope.to`, `from`, `subject`, `text`, `headers['Message-ID']`, `headers['In-Reply-To']` into the JSON above and POST to your app URL.
- **Mailgun:** map `recipient`, `sender`, `subject`, `body-plain`, `Message-Id`, `In-Reply-To` and optionally send a small middleware that forwards to this webhook.
- **Custom SMTP → HTTP:** when your mail server receives mail, build a JSON object with `to`, `from`, `subject`, `body_plain` (and optional `message_id`, `thread_id`, `received_at`) and POST to `https://your-domain/api/webhooks/inbound-email` with the secret header.
