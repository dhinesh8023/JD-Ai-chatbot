# JD-AI — Production & Local Troubleshooting Guide

---

## 1. `403 CORS_DENIED` or `403 WIDGET_ORIGIN_DENIED`
- **Cause:** Browser origin does not exactly match `CORS_ORIGINS` (for web/admin) or `WIDGET_ALLOWED_ORIGINS` (for embeddable widget). Trailing slashes or `http` vs `https` mismatches fail origin comparison.
- **Fix:** Add the exact origin (e.g. `https://jd-ai-web.vercel.app`, no trailing `/`) to Render environment variables and restart/redeploy backend.

## 2. `503 AI_NOT_CONFIGURED` in Chat Workspace
- **Cause:** `GEMINI_API_KEY` (when `AI_PROVIDER=gemini`) or `OPENAI_API_KEY` (when `AI_PROVIDER=openai`) is missing in backend environment variables.
- **Fix:** Set a valid server-side API key in `.env` (local) or Render Environment, or switch providers live inside **Admin Dashboard -> AI Model Settings**.

## 3. `503 ADMIN_CREDENTIALS_UNCONFIGURED` on Admin Login
- **Cause:** When `NODE_ENV=production`, JD-AI intentionally disables the local development bootstrap password.
- **Fix:** Set `ADMIN_EMAIL` + `ADMIN_PASSWORD` (or `ADMIN_PASSWORD_HASH`) plus `ADMIN_SESSION_SECRET` in Render Environment variables and redeploy.

## 4. Admin Auth Session Drops on Backend Restart
- **Cause:** `ADMIN_SESSION_SECRET` was left blank, causing a new ephemeral HMAC key to be generated at process boot.
- **Fix:** Set a persistent 64-char hex `ADMIN_SESSION_SECRET` in Render / `.env`.

## 5. `Supabase reachable, query check returned...` or Missing Tables
- **Cause:** Migrations `0001`–`0006` were not executed in order on Supabase PostgreSQL, or `SUPABASE_SERVICE_ROLE_KEY` was omitted.
- **Fix:** Execute all 6 SQL scripts in `supabase/migrations/` and verify `/api/health` shows `dependencies.supabase.status === "ready"`.

## 6. Direct `match_knowledge_chunks` Call Returns Permission Error
- **Expected Security Behavior:** Migration `0006` revokes `match_knowledge_chunks` from `PUBLIC`/`anon`/`authenticated` so unauthenticated callers cannot query private chunks directly. Only the Express backend using `SUPABASE_SERVICE_ROLE_KEY` invokes it.

## 7. Widget Does Not Connect When Embedded on Portfolio Site
- Check browser console for `403 WIDGET_KEY_INVALID` or `CORS_DENIED`.
- Verify `data-api-base` points to the live Render backend (`https://...onrender.com`), `data-widget-key` exists in `WIDGET_PUBLIC_KEYS`, and the host site origin is listed in `WIDGET_ALLOWED_ORIGINS`.

## 8. Voice Microphone Fails on Mobile or Non-HTTPS Origin
- Browsers restrict `navigator.mediaDevices` & Web Speech recognition to `https://` origins (or `localhost` during local dev). Deploy on HTTPS (Vercel/Render) and ensure microphone permissions are granted.
