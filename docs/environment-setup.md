# JD-AI — Environment Setup Reference

Keep all sensitive API keys, database `service_role` tokens, and admin credentials strictly on the **server side** (Render environment variables or local `.env`). Vite only bundles variables prefixed with `VITE_`.

---

## 1. Backend Environment Variables (`apps/server` / Render)

| Variable | Required | Default | Description |
|---|---|---|---|
| `NODE_ENV` | Prod: Yes | `development` | Set `production` on Render (hides stacks, enforces `Secure` cookies & strict admin bootstrap). |
| `PORT` | No | `5000` | HTTP server port (`Render` automatically injects/maps `PORT`). |
| `CORS_ORIGINS` | **Yes** | Localhost origins | Comma-separated exact origins allowed to call API (e.g. `https://jd-ai-web.vercel.app,https://jd-ai-admin.vercel.app`). |
| `SUPABASE_URL` | Prod: Yes | `""` | Supabase project URL (`https://<ref>.supabase.co`). |
| `SUPABASE_ANON_KEY` | Prod: Yes | `""` | Supabase anonymous key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Prod: **Yes** | `""` | Server-only privileged key bypassing RLS for verified ingestion & vector queries. **NEVER expose to React/browsers.** |
| `SUPABASE_STORAGE_BUCKET` | No | `knowledge-documents` | Private storage bucket for uploaded resumes/certificates/docs. |
| `AI_PROVIDER` | No | `gemini` | Active LLM adapter (`gemini` or `openai`). |
| `AI_MODEL` | No | Provider default | e.g. `gemini-2.5-flash` or `gpt-4o-mini`. |
| `GEMINI_API_KEY` | If Gemini | `""` | Google Gemini API key (free tier available in Google AI Studio). |
| `OPENAI_API_KEY` | If OpenAI | `""` | OpenAI API key (optional fallback or primary provider). |
| `EMBEDDING_PROVIDER` | No | `gemini` | `gemini`, `openai`, or `local` (deterministic 768d fallback). |
| `EMBEDDING_MODEL` | No | `text-embedding-004` | Embedding model (`768` dimensions). |
| `RAG_SIMILARITY_THRESHOLD` | No | `0.22` | Minimum vector cosine similarity score for retrieval. |
| `RAG_TOP_K` | No | `8` | Maximum retrieved chunks per prompt. |
| `EXTRA_LANGUAGES` | No | `te:Telugu,ml:Malayalam,kn:Kannada` | Comma-separated or JSON extra multilingual options. |
| `STT_PROVIDER` / `TTS_PROVIDER` | No | `web-speech` | Browser Web Speech baseline (`web-speech`) or cloud (`openai`, `groq`, `elevenlabs`). |
| `STT_API_KEY` / `TTS_API_KEY` | If Cloud Voice | `""` | Optional paid voice provider keys (falls back to `OPENAI_API_KEY` for OpenAI). |
| `ADMIN_EMAIL` | **Yes** | `admin@jd-ai.local` | Primary administrator login email. |
| `ADMIN_PASSWORD` or `ADMIN_PASSWORD_HASH` | **Yes (Prod)** | `""` | Required when `NODE_ENV=production`. Without it, production admin login returns `503`. |
| `ADMIN_SESSION_SECRET` | **Yes (Prod)** | Random per boot | High-entropy random secret (`openssl rand -hex 32`) used to HMAC-sign session tokens across restarts. |
| `ADMIN_SESSION_TTL_HOURS` | No | `24` | Admin session expiry (`1`–`168` hours). |
| `WIDGET_ALLOWED_ORIGINS` | **Yes** | Localhost origins | Comma-separated origins allowed to load widget API & script. |
| `WIDGET_PUBLIC_KEYS` | **Yes** | Demo keys | Allowed public `data-widget-key` identifiers (`jd-portfolio-public`, etc.). |
| `WIDGET_RATE_LIMIT_MAX` | No | `40` | Per-window widget request cap. |
| `RATE_LIMIT_WINDOW_MS` / `RATE_LIMIT_MAX` | No | `900000` / `100` | Global `/api` sliding rate-limit settings. |

---

## 2. Frontend Environment Variables (`apps/web` & `apps/admin` / Vercel)

| Variable | App | Required (Prod) | Description |
|---|---|---|---|
| `VITE_API_URL` | `apps/web` | **Yes** | Base URL of Render backend (e.g. `https://jd-ai-api.onrender.com`, no trailing slash). |
| `VITE_APP_NAME` | `apps/web` | No | Brand title (`JD-AI`). |
| `VITE_SUPABASE_URL` | `apps/web` | Optional | Public Supabase URL. |
| `VITE_SUPABASE_ANON_KEY` | `apps/web` | Optional | Public Supabase anon key. |
| `VITE_ADMIN_API_URL` | `apps/admin` | **Yes** | Base URL of Render backend (e.g. `https://jd-ai-api.onrender.com`). |

---

## 3. Generating Production Secrets

```bash
# Generate a 64-character hex secret for ADMIN_SESSION_SECRET
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
