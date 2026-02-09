# Stable snapshot

**Marked as stable:** 2025-02-05

This snapshot is the known-good frontend state (auth, dashboard, requests, thread conversation, resizable sidebar, thread details).

## Stable files (backup copies)

| Live file        | Stable backup        |
|------------------|----------------------|
| `public/index.html` | `public/index.stable.html` |
| `public/style.css`  | `public/style.stable.css`  |

To restore: copy the `.stable` file over the live file (e.g. `index.stable.html` → `index.html`).

## Included in this snapshot

- GET `/` serves `index.html`; static from `public/`
- Full layout: nav, sidebar (icons, narrow mode, resize), dashboard, profile, settings, requests, thread conversation (header + messages + thread details sidebar), option3–7
- Styles: layout, cards, forms, request table, thread view, tabs
