# 100% Free, Always-On CV Live Demo Deployment Guide (0 EGP / No Credit Card)

This setup runs **DevMeet Egypt** 24/7 for recruiters opening your CV link at any hour — with **zero credit card**, **zero cold starts**, and **zero accidental rebuilds**.

---

## Architecture (0 EGP / Month)

| Layer | Platform | Plan | Why |
|---|---|---|---|
| **Frontend (Angular 21)** | **Vercel** | Hobby (Free) | Global Edge CDN, instant load (< 1s), never sleeps, 100 GB bandwidth/mo |
| **Backend (.NET 11 + Hangfire)** | **Render** | Free Web Service | 750 free hours/mo (month = 744h), Frankfurt region, no card required |
| **Database (PostgreSQL)** | **Supabase** | Free (500 MB) | No monthly compute-hour cap (safe with Hangfire), Frankfurt `eu-central-1` |
| **Auth (Demo Accounts)** | **Built-in Demo JWT** | Included | 1-Click Role Login (Admin/Organizer/Host/Attendee) without self-hosted Keycloak |
| **24/7 Keep-Alive & Alerts** | **UptimeRobot** | Free | Pings `/health/live` every 5–10 min + emails you immediately if anything drops |

---

## Step 1 — Create Free PostgreSQL on Supabase (2 min)

1. Go to [supabase.com](https://supabase.com) → **New Project** (Free plan).
2. Choose Region: **Central EU (Frankfurt / `eu-central-1`)** so it sits next to Render Frankfurt (~2 ms DB latency).
3. Click **Connect** → choose **Session pooler** (port **5432**, **NOT** Direct connection because Render Free uses IPv4 and Supabase Direct is IPv6-only, and **NOT** port 6543 Transaction pooler because Hangfire + advisory locks need Session mode).
4. Copy the URI:
   ```text
   postgresql://postgres.<project-ref>:<password>@aws-0-eu-central-1.pooler.supabase.com:5432/postgres
   ```
   *(The API automatically normalizes `postgresql://` URIs and caps `MaxPoolSize=8` so you never hit Supabase Free's connection limit.)*

---

## Step 2 — Deploy Backend on Render Free (3 min)

1. Go to [dashboard.render.com/blueprint/new](https://dashboard.render.com/blueprint/new) and select this GitHub repo.
2. Render reads [`render.yaml`](../render.yaml) automatically:
   - `plan: free` (no card needed)
   - `region: frankfurt`
   - **`autoDeploy: false`** ← **Guarantees Render NEVER rebuilds/restarts on git push!**
   - `.NET` GC limits (`DOTNET_gcServer=0`, `DOTNET_GCHeapHardLimit=0x16000000`) + `Hangfire__WorkerCount=1` keep RAM well under the 512 MB limit.
   - `DemoAuth__Enabled=true` + auto-generated `DemoAuth__SigningKey` enable instant 1-Click Role Login.
3. Fill in the `sync: false` environment variables:
   - `ConnectionStrings__DefaultConnection` = your Supabase **Session Pooler** URI from Step 1.
   - `Cors__AllowedOrigins__0` = your Vercel URL (add right after Step 3, e.g. `https://devmeet-egypt.vercel.app`).
   - `ClientAppUrl` = same Vercel URL.
   - *(Optional)* `CloudinarySettings__*`, `Stripe__*`, `Brevo__ApiKey` if you want uploads/payments/emails live.
4. Keep **only this 1 service** in your Render workspace so all **750 free hours/month** go to `devmeet-api` (744h max in a 31-day month = 24/7 uptime).

---

## Step 3 — Deploy Angular Frontend on Vercel Free (2 min)

1. Go to [vercel.com/new](https://vercel.com/new) and import this GitHub repo.
2. Set **Root Directory** to `frontend`.
   - Vercel automatically reads [`frontend/vercel.json`](../frontend/vercel.json) (`npm run build:vercel`, output `dist/devmeet-web/browser`, SPA rewrites, immutable asset caching).
3. Add **1 Environment Variable**:
   - `DEVMEET_API_URL` = `https://<your-render-service>.onrender.com/api`
   *(The build script automatically sets `hubUrl` to `https://<your-render-service>.onrender.com/comments` and `authMode` to `demo`.)*
4. Click **Deploy**, then copy your `https://<your-app>.vercel.app` URL back into Render's `Cors__AllowedOrigins__0` and `ClientAppUrl` (click **Save & Deploy** once on Render).

### Lock Your CV Demo So It NEVER Rebuilds Automatically

- **Render:** Already locked via `autoDeploy: false` in `render.yaml`. Pushing to `main` will **never** trigger a Render build or restart.
- **Vercel:** Create a frozen branch `cv-live` once everything works:
  ```bash
  git checkout -b cv-live
  git push -u origin cv-live
  ```
  Then in **Vercel Project Settings → Git → Production Branch**, set it to **`cv-live`** (and disable Preview Deployments or keep `ignoreCommand`). Now you can keep developing on `main` forever — your live CV link will **never** rebuild or break unless you explicitly merge into `cv-live`!

---

## Step 4 — Keep Awake 24/7 + Down Alerts (UptimeRobot Free, 2 min)

1. Create a free account at [uptimerobot.com](https://uptimerobot.com).
2. Add **Monitor #1 (API Keep-Alive)**:
   - Type: `HTTP(s)`
   - URL: `https://<your-render-service>.onrender.com/health/live`
   - Interval: **5 minutes** (keeps Render awake 24/7; uses only ~4 MB/month out of 5,000 MB free bandwidth!)
   - Alert Contact: your email (instant alert if anything ever goes down).
3. Add **Monitor #2 (Frontend Uptime)**:
   - URL: `https://<your-app>.vercel.app`
   - Interval: **15 minutes**
4. *(Optional Backup)* In GitHub **Settings → Secrets and variables → Actions → Variables**, add `LIVE_API_URL = https://<your-render-service>.onrender.com` to enable the daily `.github/workflows/keep-alive.yml` `/health/ready` DB verification.

---

## Step 5 — 48-Hour Verification Before Sending Your CV

1. Open your Vercel URL in an Incognito window → click **Login as Admin** (1-Click Quick Role Login) → verify Events, Map, Comments, and Admin Dashboard load instantly.
2. Let UptimeRobot run for 48 hours and check:
   - **UptimeRobot:** `100%` uptime.
   - **Render → Metrics:** Memory stays stable under **~300–350 MB** (no OOM restarts).
   - **Render → Usage:** Bandwidth barely moves (< 10 MB).
3. Put the Vercel URL on your CV with confidence!
