# JD-AI — Personal AI Twin

JD-AI is an intelligent, full-stack Personal AI Twin representing **Dhinesh Jayavel**. It combines a conversational AI workspace, an independent interactive AI avatar stage, a centralized Express TypeScript backend, modular AI provider architecture, and a Supabase PostgreSQL foundation.

---

## Monorepo Architecture

```text
JD-AI/
├── apps/
│   ├── web/                # React + TypeScript + Vite + Tailwind CSS public UI (:5173)
│   └── server/             # Node.js + Express + TypeScript centralized API (:5000)
├── packages/
│   ├── shared/             # Shared TypeScript contracts (Chat, Avatar, User, Health)
│   ├── ui/                 # Reusable Tailwind UI primitives
│   └── ai-core/            # Modular AIProvider registry, adapters & prompt builder
├── supabase/
│   ├── migrations/         # PostgreSQL schema + indexes + triggers + RLS policies
│   └── functions/          # Reserved for future Supabase Edge Functions
├── scripts/
│   └── check-health.mjs    # Automated Phase 1 backend startup & endpoint smoke test
├── docs/                   # Master blueprint, architecture, roadmap & tech stack
├── .env.example            # Environment variable template (never commit .env)
└── package.json            # npm workspaces root configuration
```

---

## Prerequisites

- **Node.js** `>= 20` (tested on `v26.14.0`)
- **npm** `>= 10` (tested on `11.21.3`)
- **Git**
- A **Supabase** project (optional for Phase 1 local startup; required when applying migrations and live database operations)

---

## Installation & Setup

### 1. Install Dependencies

From the repository root (`JD-AI/`):

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root (and optionally `apps/server/.env` or `apps/web/.env`):

```bash
cp .env.example .env
```

Key variables:

| Variable | Side | Purpose |
| --- | --- | --- |
| `PORT` | Server | Express listening port (default `5000`) |
| `CORS_ORIGINS` | Server | Comma-separated allowed frontend origins (`http://localhost:5173`) |
| `SUPABASE_URL` | Server | Supabase project URL |
| `SUPABASE_ANON_KEY` | Server | Supabase public anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server | **Backend-only** privileged key (never expose to frontend) |
| `AI_PROVIDER` | Server | Active AI adapter (`gemini` or `openai`) |
| `GEMINI_API_KEY` / `OPENAI_API_KEY` | Server | LLM API keys (Phase 3+) |
| `VITE_API_URL` | Web | Backend API base URL (`http://localhost:5000`) |
| `VITE_SUPABASE_URL` | Web | Supabase project URL for client auth |
| `VITE_SUPABASE_ANON_KEY` | Web | Supabase public anon key |

### 3. Apply Supabase Database Migrations

Run `supabase/migrations/0001_initial_foundation.sql` inside your Supabase SQL Editor or via Supabase CLI (`supabase db push`). See [supabase/README.md](./supabase/README.md).

---

## Running Locally

Build shared packages first (automatically done by `npm run build` or `npm run typecheck`):

```bash
npm run build:packages
```

Start both **Express API (`:5000`)** and **React Web App (`:5173`)** in development mode:

```bash
npm run dev
```

Or run them individually:

```bash
npm run dev:server
npm run dev:web
```

---

## Verification & Testing

```bash
# 1. Build all packages, server, and web app (including TypeScript checks)
npm run build

# 2. Typecheck all workspaces
npm run typecheck

# 3. Start backend and run automated endpoint smoke tests (/api/health, /api/chat/status, /api/avatar/config, /api/dashboard/overview, POST /api/chat validation)
npm run test:health
```

---

## Phase 1 Status

### Completed in Phase 1
- Clean npm-workspaces monorepo (`apps/web`, `apps/server`, `packages/shared`, `packages/ui`, `packages/ai-core`, `supabase/`, `docs/`)
- Full TypeScript setup across frontend, backend, and shared packages
- Express backend with Helmet, CORS, rate limiting, Zod validation, centralized error handling, Supabase status layer, and modular `AIProviderRegistry`
- Health check (`GET /api/health`), dashboard telemetry (`GET /api/dashboard/overview`), chat status (`GET /api/chat/status`), and avatar config (`GET /api/avatar/config`)
- Futuristic JD-AI React + Tailwind UI foundation with independent `ChatWorkspace` and `AvatarStage` modules communicating through a shared workspace bridge
- Supabase initial SQL migration (`0001_initial_foundation.sql`) with profiles, preferences, sessions, conversations, messages, summaries, indexes, triggers, and Row Level Security

### Pending (Upcoming Phases)
- **Phase 2**: Live Supabase personal knowledge CRUD + `pgvector` + document upload & embedding pipeline
- **Phase 3**: Live RAG retrieval & LLM response generation
- **Phase 4**: Multilingual (English / Tamil / Thanglish / Hindi) & personality intelligence
- **Phase 5–6**: Three.js 3D `.glb` + Real-Photo avatar rendering & Voice STT/TTS lip-sync
- **Phase 7–8**: Separate Private Admin Dashboard (`apps/admin`) & Embeddable Widget (`apps/widget`)
- **Phase 9–12**: Security hardening, UI/UX polish, full QA, and production deployment
