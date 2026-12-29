# JD-AI — Production Deployment Guide

This guide covers full production deployment of the JD-AI monorepo across **Supabase** (PostgreSQL + `pgvector` + Private Storage), **Render** (Express REST & SSE API), and **Vercel** (Public Web App, Private Admin Control Center, and Embeddable Widget CDN).

---

## Architecture Overview

- **Public Web (`apps/web`)** -> Vercel (`https://jd-ai-web.vercel.app`)
- **Admin Dashboard (`apps/admin`)** -> Vercel (`https://jd-ai-admin.vercel.app`)
- **Widget CDN (`apps/widget`)** -> Vercel (`https://jd-ai-widget.vercel.app/jd-ai-widget.js`) or Render (`/jd-ai-widget.js`)
- **Backend API (`apps/server`)** -> Render Web Service (`render.yaml` blueprint -> e.g. `https://jd-ai-api.onrender.com`)
- **Database & Storage** -> Supabase (`SUPABASE_URL`)

## Live Production URLs & Verification Status

| Component | Platform | URL / Artifact | Current Status |
| :--- | :--- | :--- | :--- |
| Public JD-AI Website (`apps/web`) | Vercel | `https://jd-ai-web.vercel.app` | Deployed (`READY`, HTTP `200 OK`, SPA + security headers verified) |
| Admin Dashboard (`apps/admin`) | Vercel | `https://jd-ai-admin.vercel.app` | Deployed (`READY`, HTTP `200 OK`, `noindex, nofollow` verified) |
| Embeddable Widget CDN (`apps/widget`) | Vercel | `https://jd-ai-widget.vercel.app/jd-ai-widget.js` | Deployed (`READY`, HTTP `200 OK`, CORS `*` + `cross-origin` verified) |
| Backend REST API (`apps/server`) | Render | `render.yaml` (`jd-ai-api`) | Blueprint committed; awaiting user Render account connect + secrets (`GEMINI_API_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_PASSWORD_HASH`) |
| PostgreSQL + pgvector + RLS | Supabase | `supabase/migrations/0001`–`0006` | SQL migrations committed; awaiting user Supabase project provisioning & SQL execution |
| Vercel <-> Render API Linking | Vercel Env Vars | `VITE_API_URL`, `VITE_ADMIN_API_URL` | Set both env vars in Vercel projects once Render URL is live, then trigger a Vercel redeploy |

---

## Step 1 — Provision Supabase Production Database

1. Create a new Supabase project at [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. Run all 6 SQL migrations (`0001` through `0006`) and optionally `supabase/seed.sql` in order using **Supabase SQL Editor** or Supabase CLI. See [docs/database-migrations.md](./database-migrations.md).
3. Copy your **Project URL** (`SUPABASE_URL`), **anon public key** (`SUPABASE_ANON_KEY`), and **service_role secret key** (`SUPABASE_SERVICE_ROLE_KEY`).
4. Verify `knowledge-documents` Storage bucket is set to **Private** (`public = FALSE`).

---

## Step 2 — Deploy Backend API (`apps/server`) to Render

A ready-to-use Blueprint is provided in [render.yaml](../render.yaml) at the repository root.

1. In Render Dashboard, choose **New -> Blueprint** (or **New -> Web Service**) connected to `https://github.com/dhinesh8023/JD-Ai-chatbot`.
2. Render automatically reads [render.yaml](../render.yaml):
   - **Runtime:** Node 20 (`NODE_VERSION=20.18.0`)
   - **Build Command:** `npm install --no-audit --no-fund && npm run build:packages && npm run build:server && npm run build:widget`
   - **Start Command:** `npm run start --workspace=@jd-ai/server`
   - **Health Check Path:** `/api/health`
3. Set all `sync: false` secrets in Render **Environment**:
   - `NODE_ENV=production`
   - `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - `GEMINI_API_KEY` (and/or `OPENAI_API_KEY`)
   - `ADMIN_EMAIL` (your administrator login email)
   - `ADMIN_PASSWORD` (strong password >= 12 chars) or `ADMIN_PASSWORD_HASH`
   - `CORS_ORIGINS=https://jd-ai-web.vercel.app,https://jd-ai-admin.vercel.app` (exact deployed origins)
   - `WIDGET_ALLOWED_ORIGINS=https://jd-ai-web.vercel.app,https://dhinesh-jayavel-2.vercel.app,https://dhinesh-profile-plum.vercel.app`
   - `WIDGET_PUBLIC_KEYS=jd-portfolio-public,jayavel-events-public,jd-sample-public`
4. Wait for Render deploy and verify `GET https://<your-render-url>/api/health` returns `200 OK` with `"supabase": { "status": "ready" }` and `"ai": { "status": "ready" }`.

---

## Step 3 — Deploy Frontend Apps (`apps/web`, `apps/admin`, `apps/widget`) to Vercel

Each workspace app contains a pre-configured `vercel.json` with monorepo build commands, SPA rewrites, and security headers.

### 3A. Public Web App (`apps/web`)
- **Root Directory:** `apps/web`
- **Install / Build / Output:** Handled by [apps/web/vercel.json](../apps/web/vercel.json)
- **Environment Variables:**
  - `VITE_API_URL=https://<your-render-url>`
  - `VITE_APP_NAME=JD-AI`
  - `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` (optional)

### 3B. Admin Control Center (`apps/admin`)
- **Root Directory:** `apps/admin`
- **Install / Build / Output:** Handled by [apps/admin/vercel.json](../apps/admin/vercel.json) (`X-Robots-Tag: noindex, nofollow` applied automatically)
- **Environment Variables:**
  - `VITE_ADMIN_API_URL=https://<your-render-url>`

### 3C. Embeddable Widget CDN (`apps/widget`)
- **Root Directory:** `apps/widget`
- **Install / Build / Output:** Handled by [apps/widget/vercel.json](../apps/widget/vercel.json) (`Cross-Origin-Resource-Policy: cross-origin` + `Access-Control-Allow-Origin: *` headers on `/jd-ai-widget.js`)

---

## Step 4 — External Website Widget Integration

Once Render and Vercel Widget are live, embed JD-AI on external websites (e.g. `https://dhinesh-jayavel-2.vercel.app/`):

```html
<script
  src="https://jd-ai-widget.vercel.app/jd-ai-widget.js"
  data-api-base="https://jd-ai-api.onrender.com"
  data-widget-key="jd-portfolio-public"
  data-title="JD-AI — Ask About Dhinesh"
  data-theme="dark"
  data-position="bottom-right"
  data-default-language="auto"
></script>
```

Confirm the embedding site's exact origin is included in `WIDGET_ALLOWED_ORIGINS` on Render.

---

## Step 5 — Post-Deployment Integration Checklist

1. Visit Public Web URL -> verify chat streaming, Tamil/Thanglish/English detection, suggested questions, Read-Only Knowledge Explorer, and mobile responsiveness (`320px`–`1440px`).
2. Visit Admin URL -> sign in with `ADMIN_EMAIL` / `ADMIN_PASSWORD`, check **Overview** & **Security Settings -> Monitoring**, upload a test `.txt` document, verify extraction & chunks, and test **AI Testing Playground**.
3. Run `GET /api/health` -> verify `dependencies.supabase.status === "ready"` and `dependencies.ai.status === "ready"`.
4. Verify an unauthorized origin is rejected with `403 CORS_DENIED`.
