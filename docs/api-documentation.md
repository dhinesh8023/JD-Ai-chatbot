# JD-AI — REST & Streaming API Documentation

**Base URL (Local):** `http://localhost:5000`  
**Security Middleware:** Helmet, strict `CORS_ORIGINS`, `sanitizeRequestMiddleware`, `1mb` JSON limit, tiered `express-rate-limit`.

---

## 1. Health & Platform Telemetry

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/health` | Public | Dependency readiness (`supabase`, `ai`), phase metadata, uptime, and monitoring summary (`requests`, `avgLatencyMs`, `embeddingCacheHits`, `blockedAbuseRequests`). |
| `GET` | `/api/dashboard/overview` | Public | Active architecture module statuses and avatar mode metadata. |
| `GET` | `/api/avatar/config` | Public | Current 3D/photo avatar configuration & lip-sync readiness. |

---

## 2. Chat, RAG, Conversation Memory & Multilingual (`/api/chat`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/chat/languages` | Public (`max-age=60`) | Built-in (`auto`, `en`, `ta`, `thanglish`, `hi`) + configurable extra languages. |
| `GET` | `/api/chat/status` | Public | Active AI/embedding provider, RAG flag, streaming support, and token telemetry. |
| `POST` | `/api/chat` | Public (`120 req/15m`) | Grounded RAG completion with injection/abuse blocking & secret output redaction. |
| `POST` | `/api/chat/stream` | Public (`120 req/15m`) | SSE stream (`meta`, `delta`, `done`, `error`). |
| `POST` | `/api/chat/regenerate` | Public (`120 req/15m`) | Regenerates the latest or specified assistant message with updated mode/language. |
| `POST` | `/api/chat/evaluate-rag` | Public | Pre-LLM RAG diagnostics (language detection, intent, retrieval summary, follow-up suggestions). |
| `GET` | `/api/chat/conversations` | Visitor Scoped | Paginated visitor conversations (`?sessionId=&q=&page=1&limit=40`). |
| `POST` | `/api/chat/conversations` | Public | Creates a new isolated conversation thread. |
| `GET` | `/api/chat/conversations/:id` | Visitor Scoped | Paginated conversation messages (`?sessionId=&page=1&limit=200`). Requires matching `sessionId` for scoped threads. |
| `PATCH` | `/api/chat/conversations/:id` | Visitor Scoped | Rename thread or toggle mode/language/memory (`body.sessionId`). |
| `POST` | `/api/chat/conversations/:id/clear` | Visitor Scoped | Clears messages in a thread (`sessionId`). |
| `DELETE` | `/api/chat/conversations/:id` | Visitor Scoped | Deletes a visitor thread (`?sessionId=`). |
| `PATCH` | `/api/chat/conversations/:id/messages/:messageId/feedback` | Visitor Scoped | Records `'up' | 'down' | null` feedback. |
| `GET` / `PUT` / `DELETE` | `/api/chat/memory/:sessionId` | Visitor Scoped | Manages opt-in visitor preference memory (strictly isolated from Dhinesh's KB). |

---

## 3. Knowledge Base & Documents

### Public Scope (`/api/knowledge`) — Strictly Verified & Public Records Only
| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/knowledge/categories` | Public (`max-age=60`) | Returns 13 knowledge categories and document source categories. |
| `GET` | `/api/knowledge/stats` | Public / Optional Admin | Aggregate counts (private/unverified breakdowns zeroed when unauthenticated). |
| `GET` | `/api/knowledge/items` | Public Read (`401` on `?visibility=private`) | Paginated verified public knowledge items (`?page=&limit=&category=&q=`). |
| `GET` | `/api/knowledge/items/:id` | Public Read (`404` if private/unverified) | Item details and chunk list. |
| `GET` | `/api/knowledge/documents` | Public Read | Paginated verified public documents only. |
| `GET` | `/api/knowledge/documents/:id` | Public Read (`404` if private/unverified) | Public document details & pipeline steps. |
| `POST` | `/api/knowledge/search` | Public Scope (`401` on `scope: 'admin'`) | Vector + keyword hybrid search over verified public knowledge chunks. |

> **All mutating routes** (`POST/PUT/DELETE /items`, `POST/PATCH/DELETE /documents`, `/documents/:id/reprocess`) require valid Admin authentication (`requireAdmin`, `401 ADMIN_UNAUTHORIZED` when unauthenticated).

---

## 4. Voice Interaction (`/api/voice`)

| Method | Path | Auth | Description |
|---|---|---|---|
| `GET` | `/api/voice/config` | Public | Active STT/TTS provider configuration and supported speech locales (`en-IN`, `en-US`, `ta-IN`, `hi-IN`). |
| `POST` | `/api/voice/stt` | Public | Cloud Speech-to-Text audio upload (`multipart/form-data` `audio` up to `15MB`, returns `503` if `web-speech`). |
| `POST` | `/api/voice/tts` | Public | Cloud Text-to-Speech synthesis (`text`, `speed`, `voiceId`, returns audio buffer or `503` if `web-speech`). |

---

## 5. Administrator Control Center (`/api/admin`)

- **Public Auth:**
  - `POST /api/admin/auth/login` (`30 req/15m` brute-force protection, salted `scrypt`, sets HttpOnly cookie `jd_admin_session` + Bearer `sessionToken`)
  - `POST /api/admin/auth/register` (Always `403 ADMIN_REGISTRATION_DISABLED`)
- **Protected Routes (`requireAdmin` via HttpOnly cookie or `Authorization: Bearer <token>`):**
  - `GET /api/admin/auth/me`, `POST /api/admin/auth/logout`, `GET /api/admin/auth/sessions`, `DELETE /api/admin/auth/sessions/:id`, `POST /api/admin/auth/change-password`
  - `GET /api/admin/overview`, `GET /api/admin/analytics`
  - `GET /api/admin/config`, `PATCH /api/admin/config` (live AI/RAG/personality/language/voice/website/security settings without exposing API keys)
  - `GET /api/admin/conversations` (paginated), `GET /api/admin/conversations/:id`, `DELETE /api/admin/conversations/:id`
  - `POST /api/admin/playground` (Admin RAG testing + Personal vs Professional comparison)
  - `GET /api/admin/security/audit-logs`
  - `GET /api/admin/monitoring` (`Cache-Control: no-store`) & `GET /api/admin/backup/export` (secret-free backup snapshot)
  - `/api/admin/knowledge/*` (full authenticated CRUD, private documents, `.pdf`/`.docx`/`.txt`/`.md`/`.json` uploads, `scope: 'admin'` search)

---

## 6. Embeddable Widget (`/api/widget` & `/jd-ai-widget.js`)

| Method | Path | Protection | Description |
|---|---|---|---|
| `GET` | `/jd-ai-widget.js` | `Cross-Origin-Resource-Policy: cross-origin` | Compiled Shadow DOM IIFE widget script bundle (`~20.7 kB`). |
| `GET` | `/api/widget/config` | `widgetRateLimiter` + `requireAuthorizedWidget` | Origin-restricted branding, mode, language, and AI readiness metadata. |
| `POST` | `/api/widget/chat` | Origin + `widgetKey` + Rate Limit | Cross-origin widget RAG chat completion. |
| `POST` | `/api/widget/chat/stream` | Origin + `widgetKey` + Rate Limit | Cross-origin widget SSE stream. |
