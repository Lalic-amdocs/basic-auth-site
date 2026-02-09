/**
 * Table reference:
 *
 * users: id, email (unique), password_hash, name, linked_email (unique, nullable), created_at
 *
 * email_threads: id, thread_id (unique), subject, first_sender, first_body_plain, first_received_at, created_at, updated_at
 *   — One row per thread. Requests list shows these (replies do not create new entries).
 *
 * emails: id, message_id (unique), thread_id, sender, recipient, cc, bcc, reply_to,
 *         subject, body_plain, body_html, received_at, labels, created_at
 *   — One row per message; thread_id ties replies to the same thread.
 */
