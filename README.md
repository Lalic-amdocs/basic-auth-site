# Basic Auth Website

A simple website with **Register** and **Login**, plus a dashboard after sign-in.

## What's included

- **Backend:** Node.js + Fastify
  - `POST /api/register` — create account (email, password, optional name)
  - `POST /api/login` — sign in
  - `GET /api/me` — current user (requires JWT)
- **Frontend:** HTML, CSS, and vanilla JS
  - Login / Register tabs
  - Dashboard after login with logout

Users are stored **in memory** (no database). Restarting the server clears accounts.

## Run

```bash
cd basic-auth-site/server
npm install
npm start
```

Then open **http://localhost:4000** in your browser.

- **Dev mode** (auto-restart on file change): `npm run dev`

## Environment

- `PORT` — default `4000`
- `JWT_SECRET` — optional; set in production
