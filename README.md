# JD-AI — Personal AI Twin of Dhinesh Jayavel

**JD-AI** is an intelligent, full-stack Personal AI Twin representing **Dhinesh Jayavel**. It is more than a static portfolio or generic chatbot: visitors can converse with Dhinesh's grounded digital identity in **English, Tamil, Thanglish, Hindi**, and configurable languages via **text or voice**, while Dhinesh maintains verified knowledge, uploads documents (PDF/DOCX/TXT/MD/JSON), tests RAG behavior, and exports secret-free backups from an authenticated Admin Control Center.

---

## Key Features

- **Grounded RAG Digital Twin (`@jd-ai/ai-core`, `apps/server`)**: Hybrid pgvector semantic + keyword retrieval across 13 knowledge categories, strict verification/privacy gating, conflicting-fact detection (e.g., CGPA reconciliation), source attribution, and anti-hallucination guardrails.
- **Multilingual Intelligence**: Automatic detection and consistent cross-lingual retrieval across **English**, **Tamil**, **Thanglish**, **Hindi**, and extra configurable languages (`EXTRA_LANGUAGES`), preserving follow-up language & technical facts.
- **Conversation Memory & Streaming**: SSE real-time streaming (`POST /api/chat/stream`), conversation persistence, search, inline rename, clear/delete, feedback (`up`/`down`), regenerate, stop generation, and strictly isolated opt-in visitor memory.
- **Interactive 3D Digital Human Avatar & Voice Interaction**: MIT-licensed rigged 3D human `.glb` avatar (`Three.js`, `@react-three/fiber`, `@react-three/drei`, `rocketbox-threejs`) featuring eye blinking, pointer gaze/head tracking, `idle`/`listening`/`thinking`/`speaking` skeletal animation states, real-time viseme lip-sync, and 1-click **3D Avatar <-> Real Photo** toggle synced with **Speech-to-Text** and **Text-to-Speech** playback.
- **Private Admin Control Center (`apps/admin`)**: Salted `scrypt` login, HttpOnly cookies + Bearer tokens, zero public registration, 16+ management sections, live AI model/RAG/voice configuration, AI Testing Playground, Monitoring dashboard, and secret-free JSON backup export.
- **Embeddable Shadow DOM Widget (`apps/widget`)**: Zero-dependency `~20.7 kB` IIFE script (`jd-ai-widget.js`) with origin/widgetKey security, SSE streaming, multilingual + voice support, dark/light theming, and mobile viewport adaptation.
- **Security & Performance**: Recursive XSS/prototype sanitization, Helmet headers, tiered rate limiters, prompt injection blocking & credential output redaction, LRU+TTL embedding caching, API pagination, `React.lazy()` route splitting, and responsive layouts (`320px`–`1920px`).

---

## Monorepo Architecture

```text
JD-AI/
├── apps/
│   ├── web/                # Public React + TypeScript + Tailwind UI (:5173 -> Vercel)
│   ├── admin/              # Private Admin Control Center (:5174 -> Vercel)
│   ├── widget/             # Shadow DOM embeddable widget + Studio (:5175 -> Vercel / Server)
│   └── server/             # Centralized Express REST & SSE API (:5000 -> Render)
├── packages/
│   ├── shared/             # Shared TypeScript contracts & design tokens
│   ├── ui/                 # Reusable dark-luxury Tailwind primitives
│   └── ai-core/            # Modular LLM adapters, RAG prompt engine, language, security guards
├── supabase/
│   ├── migrations/         # SQL migrations 0001 through 0006 (pgvector, RLS, private storage)
│   └── seed.sql            # Baseline seed records
├── scripts/                # Automated QA, RAG, Security, Voice, Admin & Widget test suites
├── docs/                   # Architecture, API, Deployment, Env, DB, QA & Security docs
├── render.yaml             # Render backend deployment blueprint
└── .env.example            # Complete environment variable template
```

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Vite 6, Tailwind CSS, Three.js, React Three Fiber, Drei, Lucide React
- **Backend:** Node.js (`>= 20`), Express 5, TypeScript, Zod, Helmet, Multer, `express-rate-limit`
- **Database & Storage:** Supabase PostgreSQL, `pgvector` (`768d` HNSW + composite indexes), Row Level Security (RLS), Private Storage bucket (`knowledge-documents`)
- **AI & Voice:** Google Gemini / OpenAI REST adapters, Hybrid RAG, `pdf-parse`, `mammoth`, Web Speech API (+ optional Whisper / ElevenLabs)
- **Hosting Targets:** **Vercel** (`apps/web`, `apps/admin`, `apps/widget`), **Render** (`apps/server`), **Supabase** (PostgreSQL + Storage)

---

## Installation & Local Development

### 1. Prerequisites
- **Node.js** `>= 20` and **npm** `>= 10`

### 2. Install & Configure
```bash
npm install
cp .env.example .env
```
Edit `.env` to add your `GEMINI_API_KEY` (or `OPENAI_API_KEY`), `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `ADMIN_EMAIL`, and `ADMIN_PASSWORD`. *(Without cloud keys, the server automatically runs with deterministic local vector storage & local fallback persistence for offline testing.)*

### 3. Apply Database Migrations (Supabase)
Run migrations `0001` through `0006` in order inside the Supabase SQL Editor. See [docs/database-migrations.md](./docs/database-migrations.md).

### 4. Start All Applications Locally
```bash
npm run build
npm run dev
```
- **Public Web App:** `http://localhost:5173/`
- **Admin Control Center:** `http://localhost:5174/`
- **Widget Studio:** `http://localhost:5175/`
- **Backend API & Health:** `http://localhost:5000/api/health`

---

## Verification & Automated QA Suites

```bash
npm run build
npm run typecheck

# All 11 automated end-to-end verification suites:
npm run test:qa
npm run test:security
npm run test:health
npm run test:knowledge
npm run test:rag
npm run test:memory
npm run test:multilingual
npm run test:voice
npm run test:admin
npm run test:widget
npm run test:gemini
```

---

## Production Deployment & Documentation

| Guide | Purpose |
|---|---|
| [docs/deployment.md](./docs/deployment.md) | Step-by-step **Render** + **Vercel** + **Supabase** + **Widget CDN** production deployment guide |
| [docs/environment-setup.md](./docs/environment-setup.md) | Complete server (`apps/server`) and browser (`VITE_*`) environment variable reference |
| [docs/database-migrations.md](./docs/database-migrations.md) | `0001`–`0006` SQL migration order, `pgvector` HNSW indexes, RLS & backup strategy |
| [docs/api-documentation.md](./docs/api-documentation.md) | Complete REST, SSE streaming, Admin & Widget API reference |
| [docs/qa-report.md](./docs/qa-report.md) | Phase 11 QA findings, resolved bugs, and 11/11 test verification results |
| [docs/security-and-performance-report.md](./docs/security-and-performance-report.md) | Phase 9 security hardening, chunk splitting & monitoring report |
| [docs/troubleshooting.md](./docs/troubleshooting.md) | Solutions for CORS, Supabase RLS, production auth, voice & widget issues |

### Live Deployment & Portfolio Integration
- **Public Portfolio 1 (Previous):** https://dhinesh-profile-plum.vercel.app/
- **Public Portfolio 2 (Current):** https://dhinesh-jayavel-2.vercel.app/
- **Public JD-AI Web App (Vercel — Live):** https://jd-ai-web.vercel.app
- **Admin Control Center (Vercel — Live):** https://jd-ai-admin.vercel.app
- **Embeddable Widget CDN (Vercel — Live):** https://jd-ai-widget.vercel.app/jd-ai-widget.js
- **Backend API Blueprint (Render — Ready to Provision):** `render.yaml` (`apps/server`, health path `/api/health`) — connect your Render account and set `VITE_API_URL` / `VITE_ADMIN_API_URL` on Vercel once the Render URL is live.
- **Database & Vector Store (Supabase — Migrations Ready):** `supabase/migrations/0001_initial_foundation.sql` through `0006_security_rls_and_performance.sql` — execute in your Supabase project and populate backend env vars.
- **Full Deployment Guide:** See [docs/deployment.md](./docs/deployment.md), [docs/environment-setup.md](./docs/environment-setup.md), [docs/database-migrations.md](./docs/database-migrations.md), and [docs/troubleshooting.md](./docs/troubleshooting.md).

## Screenshots & Previews
- **Phase 1–11 Visual Verification Previews & QA Evidence:** Documented in [docs/qa-report.md](./docs/qa-report.md) covering desktop (`1920x1080`, `1440x900`, `1366x768`), tablet (`1024x768`, `768x1024`), and mobile (`430x932`, `390x844`, `375x812`, `320x700`) layouts across the chat workspace, 3D/photo avatar, voice modal, admin dashboard, and embeddable widget.
- **Live Vercel Previews:** Open https://jd-ai-web.vercel.app (Public AI Twin), https://jd-ai-admin.vercel.app (Admin Dashboard), and https://jd-ai-widget.vercel.app/jd-ai-widget.js (Widget Bundle).

---

## Completed Development Phases (0 – 12)
- **Phase 0 – 1**: Repository audit, architecture blueprints, monorepo foundation & dark-luxury chat UI
- **Phase 2 – 3**: 13-category knowledge CRUD, 10-step document pipeline, `pgvector` RAG & Gemini/OpenAI integration
- **Phase 4 – 6**: Multi-turn memory/streaming, English/Tamil/Thanglish/Hindi intelligence & voice interaction (STT/TTS)
- **Phase 7 – 8**: Private Admin Control Center (`apps/admin`), Shadow DOM embeddable widget (`apps/widget`) & portfolio RAG specs
- **Phase 9 – 11**: Security hardening, performance optimization, premium responsive UI (`320px`–`1920px`), and full QA (`11/11` suites + bug fixes)
- **Phase 12**: Render blueprint (`render.yaml`), Vercel configs (`apps/*/vercel.json`), production docs, and Vercel deployments
