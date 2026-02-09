# Deploying ABA (basic-auth-site)

Your app is a Node (Fastify) server with SQLite and static frontend. It already uses `PORT`, `HOST`, and `DATABASE_PATH` from the environment.

---

## Option 1: Railway (easiest, free tier)

1. **Create account:** [railway.app](https://railway.app) → Sign up (e.g. GitHub).

2. **New project:** Dashboard → **New Project** → **Deploy from GitHub repo**. Connect GitHub and select the repo that contains `basic-auth-site` (or upload the folder — see below).

3. **Repo root:** If the repo root is `basic-auth-site` (the folder with `server/` and `public/`), leave **Root Directory** empty. If the repo root is the parent of `basic-auth-site`, set **Root Directory** to `basic-auth-site`.

4. **Build & start:**  
   In the service → **Settings** → set **Build Command** to `npm run build` (installs server deps in `server/`). **Start Command** to `npm start` (runs `node server/src/index.js`). If Railway doesn’t show a build field, add a **Nixpacks** or build step that runs `npm run build` before start.

5. **Variables:** In the Railway project → your service → **Variables** tab, add:
   - `JWT_SECRET` = a long random string (e.g. generate with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`).
   - Optional: `DATABASE_PATH` — leave unset to use the default (file in `server/data/`). On Railway the disk is ephemeral unless you add a **Volume** (so DB can reset on redeploy).

6. **Port:** Railway sets `PORT` automatically; no need to set it.

7. **Domain:** In the service → **Settings** → **Networking** → **Generate Domain**. You get a URL like `https://your-app.up.railway.app`. Use this for Power Automate:
   `https://your-app.up.railway.app/api/webhooks/inbound-email`

**If you don’t use GitHub:** Railway → **New Project** → **Empty Project** → **Deploy from local** (install Railway CLI, then `railway link` and `railway up` from the `basic-auth-site` folder).

---

## Option 2: Render

1. **Create account:** [render.com](https://render.com) → Sign up.

2. **New Web Service:** Connect your repo → **New** → **Web Service**. Select the repo; set **Root Directory** to `basic-auth-site` if the repo root is above it.

3. **Build:**
   - **Build Command:** `npm run build` (or `cd server && npm ci`)
   - **Start Command:** `npm start` (or `node server/src/index.js`)

4. **Environment:** Add `JWT_SECRET` (and optional `DATABASE_PATH`). Render sets `PORT` for you.

5. **Deploy:** After deploy, use the URL Render gives you, e.g. `https://your-app.onrender.com/api/webhooks/inbound-email`.

Note: On free tier, the app may spin down when idle; the first request after idle can be slow.

---

## Option 3: Fly.io

1. **Install Fly CLI:** [fly.io/docs](https://fly.io/docs/hands-on/install-flyctl/) (Windows: `powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"`).

2. **In your project folder** (`basic-auth-site`):
   ```bash
   fly launch
   ```
   Choose app name, region; say no to Postgres if asked.

3. **Dockerfile:** Fly can use Nixpacks (auto-detect Node). If you need a Dockerfile, create one in `basic-auth-site` that:
   - Uses `node:20` (or 18).
   - Copies `server/` and `public/`, runs `npm ci` in `server`, and runs `node server/src/index.js` with `PORT=8080` and host `0.0.0.0`. Your app already listens on `0.0.0.0` when `HOST` is set.

4. **Secrets:** `fly secrets set JWT_SECRET=your-long-secret`

5. **URL:** After deploy, `https://your-app.fly.dev/api/webhooks/inbound-email`.

---

## Checklist before deploy

- [ ] Set **JWT_SECRET** in the host’s environment (never commit it).
- [ ] Root `package.json` exists so the host runs `npm run build` and `npm start` from the repo root (see above).
- [ ] If you need the DB to persist on Railway, add a **Volume** and set **DATABASE_PATH** to a path inside that volume (e.g. `/data/emails.db`).

---

## After deploy

- **Web app:** Open `https://your-app-url/` in a browser (login/register, set linked email).
- **Webhook for Power Automate / n8n:** Use `https://your-app-url/api/webhooks/inbound-email`. If you use a secret, set **X-Webhook-Secret** (or **Authorization**) in the flow.
