# JD-AI — Personal AI Twin

JD-AI is an intelligent, full-stack Personal AI Twin representing **Dhinesh Jayavel**. It combines a dark-luxury conversational AI chatbot interface, an independent interactive AI avatar stage, a centralized Express backend, modular AI provider architecture, and a Supabase PostgreSQL foundation.

---

## Monorepo Architecture

```text
JD-AI/
├── apps/
│   ├── web/                # React + TypeScript + Vite + Tailwind CSS public UI (:5173)
│   ├── admin/              # Private authenticated JD-AI Admin Control Center (:5174)
│   ├── widget/             # Standalone Shadow DOM embeddable widget + Studio (:5175)
│   └── server/             # Node.js + Express + TypeScript centralized API (:5000)
├── packages/
│   ├── shared/             # Shared TypeScript contracts (Chat, Avatar, User, Health)
│   ├── ui/                 # Reusable Tailwind UI primitives
│   └── ai-core/            # Modular AIProvider registry, adapters & prompt builder
├── supabase/
│   ├── migrations/         # PostgreSQL migrations (0001 foundation + 0002 docs & settings)
│   └── functions/          # Reserved for future Supabase Edge Functions
├── scripts/
│   └── check-health.mjs    # Automated Phase 1 backend startup & endpoint smoke test
├── docs/                   # Phase 0 audit, architecture, roadmap & tech stack
├── .env.example            # Environment variable template (never commit .env)
└── package.json            # npm workspaces root configuration
```

---

## Prerequisites

- **Node.js** `>= 20` (tested on `v26.14.0`)
- **npm** `>= 10` (tested on `11.21.3`)
- **Git**
- A **Supabase** project (optional for Phase 1 local startup; required when applying migrations and verifying live DB connectivity)

---

## Installation & Setup

### 1. Install Dependencies

From the repository root (`JD-AI/`):

```bash
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env` at the repository root (or inside `apps/server/.env` and `apps/web/.env`):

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

Run the SQL migrations in order inside your Supabase SQL Editor or via Supabase CLI (`supabase db push`):

1. `supabase/migrations/0001_initial_foundation.sql` — `user_profiles`, `user_preferences`, `user_sessions`, `conversations`, `messages`, `chat_history_summaries`
2. `supabase/migrations/0002_knowledge_documents_and_system_settings.sql` — `knowledge_documents`, `system_settings` + public/admin RLS policies

See [supabase/README.md](./supabase/README.md).

---

## Running Locally

Start both **Express API (`:5000`)** and **React Web App (`:5173`)** in development mode:

```bash
npm run dev
```

Or run them individually:

```bash
npm run dev:server
npm run dev:web
```

Open **http://127.0.0.1:5173/** (or `http://localhost:5173/`).

---

## Verification & Testing

```bash
# 1. Build all packages, server, and web app (including TypeScript checks)
npm run build

# 2. Typecheck all workspaces
npm run typecheck

# 3. Start backend and run automated tests (Health, Knowledge, RAG, Memory & Multilingual)
npm run test:health
npm run test:knowledge
npm run test:rag
npm run test:memory
npm run test:multilingual
npm run test:voice
npm run test:admin
npm run test:widget
npm run test:gemini
npm run test:security
npm run test:qa
```

---

## Phase 1 Status

### Completed in Phase 1
- **Monorepo & Tooling**: npm workspaces (`apps/web`, `apps/server`, `packages/shared`, `packages/ui`, `packages/ai-core`, `supabase/`, `docs/`).
- **Chatbot Interface**: JD-AI branding, welcome screen (`"Hey! I'm JD-AI, the digital twin of Dhinesh Jayavel."`), 6 interactive suggested questions, user/AI message bubbles, `+ New Chat`, conversation sidebar with thread switching & deletion, `Clear` conversation button, personality mode selector, language selector, microphone placeholder, and responsive desktop/mobile layouts.
- **Avatar Stage Foundation**: Independent `AvatarStage` module (`3d`/`photo` mode switcher & animation state controls) bridged to chat state.
- **Express Backend**: `trust proxy`, Helmet, CORS, rate limiting, Zod validation, centralized error handling, Supabase connectivity check, modular `AIProviderRegistry`, `/api/health`, `/api/dashboard/overview`, `/api/chat/status`, `/api/chat`, and `/api/avatar/config`.
- **Supabase Database Foundation**: Migrations `0001` & `0002` covering users, sessions, conversations, messages, chat summaries, knowledge documents, and system settings with RLS.

### Completed in Phase 2
- **13 Knowledge Categories**: Personal Introduction, Academic Background, Technical Skills, Programming Languages, Frameworks & Libraries, Projects, Internships, Certifications, Achievements, Career Goals, Hobbies & Interests, Professional Experience, Portfolio & Social Links.
- **Knowledge CRUD & Synchronization**: Add, edit, delete, categorize, search, preview, verify, and toggle public/private visibility with automatic chunk & vector synchronization.
- **10-Step Document Processing Pipeline**: Upload `.pdf`, `.docx`, `.txt`, `.md`, `.json` → validation → secure storage → extraction (`pdf-parse`, `mammoth`, UTF-8) → cleaning → chunking → metadata → 768-dim embeddings → vector storage → status tracking.
- **Verification & Privacy Guardrails**: Distinguishes `verified`, `unverified`, `outdated`, `missing`, and private items, blocking non-verified or private chunks from public retrieval (`match_knowledge_chunks` + local vector store).
- **Supabase Migration**: `0003_personal_knowledge_and_pgvector.sql` + `supabase/seed.sql`.

### Completed in Phase 3
- **Configurable LLM Integration (`packages/ai-core`)**: Real `GeminiProviderAdapter` and `OpenAIProviderAdapter` REST integrations with `AbortController` timeouts (`AI_TIMEOUT_MS`), exponential backoff retries (`AI_MAX_RETRIES`), error mapping, and cumulative token usage telemetry (`getTokenTelemetry()`).
- **12-Step RAG Pipeline (`apps/server/src/services/rag.service.ts`)**: Language detection (`en`, `ta`, `thanglish`, `hi`), intent classification, follow-up contextualization, query embedding, `pgvector` / local vector search, similarity thresholding, strict verification & privacy filtering, conflicting-fact detection (e.g., CGPA conflicts), grounded JD-AI Digital Twin system prompt (10 non-overridable rules), source attribution (`SourceAttribution[]`), and conversation persistence (`ConversationStore`).
- **Frontend Source Attribution & Mobile Responsiveness**: AI message bubbles display verified sources + retrieval disclaimer; unconfigured LLM states display live Phase 3 RAG diagnostics without faking answers; responsive across `320px`–`1920px+` (`ChatWorkspace` prioritized above `AvatarStage` on `< 1280px`).
- **AI Evaluation Suite**: `scripts/test-rag-phase3.mjs` tests known info, unknown info, conflicting CGPA, outdated & private blocking, follow-up questions, retry recovery, 401/504 errors, and token telemetry.

### Completed in Phase 4
- **Conversation Management**: New chat, persistent history, auto titles, inline rename, conversation search, clear conversation, delete, and message timestamps with per-session isolation.
- **Context Awareness & Memory Architecture**: Active topic tracking, pronoun/anaphora resolution (`"that project"`, `"which technologies did he use?"`), topic-shift detection, rolling conversation summaries, and opt-in visitor long-term preferences (`PreferencesPage.tsx` + `visitor_memory_profiles`) strictly isolated from Dhinesh's verified knowledge base.
- **Chat Experience & Streaming**: SSE streaming (`POST /api/chat/stream`), typing indicator, Stop generation, Copy response, Thumbs Up/Down feedback, Regenerate (`POST /api/chat/regenerate`), Retry failed requests, and dynamic suggested follow-up questions.
- **Supabase Migration**: `0004_conversation_memory_and_feedback.sql`.

### Completed in Phase 5
- **Multilingual Intelligence (`packages/ai-core/src/multilingual/language-engine.ts`)**: Automatic detection for English, Tamil, Thanglish, Hindi, and configurable extra languages (`EXTRA_LANGUAGES`), mixed-language detection, and follow-up language preservation.
- **Cross-Lingual RAG & Factual Consistency**: Concept expansion bridges Tamil/Thanglish/Hindi queries to identical verified English knowledge chunks while keeping technical terms, project details, qualifications, dates, and achievements strictly accurate.
- **Dynamic Language Selector**: `GET /api/chat/languages` drives both `ChatWorkspace` and `PreferencesPage` selectors.

### Completed in Phase 6
- **Speech-to-Text (`useVoiceModule.ts` + `/api/voice/stt`)**: Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`) and optional cloud Whisper (`openai` / `groq`) support for **English (`en-IN`, `en-US`)**, **Tamil (`ta-IN`)**, and **Hindi (`hi-IN`)**, with explicit microphone permission handling, live interim transcript indicator, recording cancellation, and editable transcription preview before sending.
- **Text-to-Speech & Audio Controls (`VoicePlayerBar.tsx` + `/api/voice/tts`)**: Browser `SpeechSynthesis` and optional cloud TTS (`openai` / `elevenlabs`) with Play, Pause, Resume, Stop, speed control (`0.75x`–`1.5x`), voice profile selector, auto-speak toggle, and per-message `Read response aloud` controls.
- **Avatar Synchronization & Provider Documentation**: Live `listening` sonar rings and `speaking` waveform visualizer in `AvatarStage.tsx`; pricing, setup, and limitations documented in [docs/voice-providers.md](./docs/voice-providers.md).

### Completed in Phase 7
- **Private Admin Dashboard (`apps/admin` on `:5174`)**: Authenticated administrator console covering **Overview**, **AI Testing Playground**, **Conversations**, **Visitor Analytics**, **Personal Information**, **Knowledge Base**, **Documents**, **Education**, **Technical Skills**, **Projects**, **Internships**, **Achievements**, **AI Personality Settings**, **AI Model Settings**, **Voice Settings**, **Language Settings**, and **Security Settings**.
- **Hardened Admin Auth & Security (`admin-auth.service.ts`, `adminAuth.ts`, `0005_admin_dashboard_and_security.sql`)**: Salted `scrypt` password hashing, HMAC-signed HttpOnly cookies + Bearer sessions, brute-force lockouts, zero public registration (`403 ADMIN_REGISTRATION_DISABLED`), session revocation, password rotation, and security audit logging.
- **Live Runtime Configuration & AI Playground (`runtime-config.service.ts`, `admin-data.service.ts`)**: Live provider/model/temperature/token/RAG/personality/voice/language updates applied directly to backend inference without leaking API keys, plus side-by-side Personal vs. Professional RAG & multilingual testing.

### Completed in Phase 8
- **Embeddable Shadow DOM Widget (`apps/widget` on `:5175`, 20 KB IIFE bundle `jd-ai-widget.js`)**: Self-contained floating launcher + expandable chat dialog isolated in Shadow DOM (`attachShadow({ mode: 'open' })`), featuring JD-AI branding, welcome message, starter suggestions, conversation context persistence, SSE streaming, Tamil/Thanglish/English/Hindi selector, Personal/Professional/Auto personality modes, voice input (STT) + Text-to-Speech (TTS), and mobile responsiveness (`320px+`).
- **Customization & Widget Studio**: Configurable `position` (`bottom-right`/`bottom-left`), `primaryColor`, `theme` (`dark`/`light`), `chatbotTitle`, `welcomeMessage`, `initialSuggestions`, `defaultLanguage`, and `widgetKey` via `<script data-...>` attributes or `window.JDAIWidget.init(...)`. See [docs/widget-integration.md](./docs/widget-integration.md).
- **Origin & Rate-Limit Security (`widgetSecurity.ts`, `widget.routes.ts`)**: Enforces `WIDGET_ALLOWED_ORIGINS` (CORS + `requireAuthorizedWidget`), public `WIDGET_PUBLIC_KEYS` validation, `WIDGET_RATE_LIMIT_MAX` abuse protection, Zod validation, and `Cross-Origin-Resource-Policy: cross-origin` script delivery without any API secrets in client scripts.

### Personal AI Twin Knowledge Base & Gemini Integration
- **Verified Identity & Portfolio Separation (`identity-seed.service.ts`, `supabase/seed.sql`, `system-prompt.ts`)**: Automatically seeds verified personal biography, education, skills, internships, certifications/goals, GitHub (`https://github.com/dhinesh8023`), LinkedIn, Instagram (`@jayavel_decorators_dpi`, `@jayavel_catering_dpi`), and distinguishes **Portfolio 1 – Previous Portfolio** (`https://dhinesh-profile-plum.vercel.app/`) vs **Portfolio 2 – Current Portfolio** (`https://dhinesh-jayavel-2.vercel.app/`).
- **Verified Project Repositories & Deployments**: Seeds **Study Material** (`Study-Material` / `study-material-6gje.vercel.app`), **Internship Mini Builds** (`Intern_2`), **Campus-L-T** (`Campus-L-T` / `campus-l-t-liard.vercel.app`), **Jayavel Event Decorators** (`Jayavel-event-decorators`), and **Drive with Legal AI** (`Drive-with-Legal-using-AI` / `drive-legal-ai-gray.vercel.app`).
- **Flexible Project Documentation Schema (`ProjectKnowledgeProfile`)**: Allows Dhinesh to add detailed problem statements, architecture, databases, features, contributions, and challenges anytime via Admin UI or API without modifying code; Gemini strictly avoids fabricating unprovided project fields.

### Completed in Phase 9
- **Backend Transport & Request Hardening**: Recursive XSS/control-byte/prototype-pollution sanitization (`sanitize.ts`), Helmet CSP/frameguard/referrer headers, strict CORS (`403` deny), tiered rate limits (`/api/admin/auth/login` `30/15m`, `/api/chat` `120/15m`), atomic `admin-db.json` file writes (`admin-auth.service.ts`), and credential-redacted error responses without production stack exposure (`errorHandler.ts`).
- **Supabase RLS & Storage Lockdown (`0006_security_rls_and_storage_hardening.sql`)**: Revoked `match_knowledge_chunks` RPC from `PUBLIC`/`anon`/`authenticated` (restricted to `service_role`), locked `knowledge-documents` Storage bucket to `public = FALSE`, and added composite query indexes.
- **AI Prompt Injection & Upload Security**: `ai-guard.ts` (`detectPromptInjectionAndAbuse`, `sanitizeRetrievedContext`, `validateAndRedactAIOutput`) + System Prompt Rule 14 + `document-pipeline.service.ts` checks blocking path-traversal names, disguised PE/ELF/NUL-byte payloads, and malformed JSON.
- **Performance, Pagination, Monitoring & Backups**: LRU+TTL `EmbeddingService` cache, endpoint pagination across conversations/items/documents, `Cache-Control` policies, `React.lazy` route splitting + Vite `manualChunks` (`apps/web` main chunk reduced from `592.76 kB` to `285.37 kB`), live `/api/admin/monitoring`, and secret-free `/api/admin/backup/export`. See [docs/security-and-performance-report.md](./docs/security-and-performance-report.md).

### Completed in Phase 10
- **Premium Dark-Luxury UI & Shared Primitives (`packages/ui`, `apps/web/src/index.css`, `apps/admin/src/index.css`)**: Refined obsidian/charcoal/deep-purple/neon-magenta/warm-gold glassmorphism (`Button`, `Card`, `ErrorBanner`, `LoadingSpinner`), high-contrast `:focus-visible` focus rings, `@media (prefers-reduced-motion: reduce)` safeguards, and `overflow-x: clip` layout stability.
- **Public Chat & Responsive Mobile Ergonomics (`AppShell.tsx`, `ChatWorkspace.tsx`, `VoicePlayerBar.tsx`, `PreferencesPage.tsx`, `AvatarStage.tsx`)**: Smooth slide-out mobile sidebar drawer with backdrop scrim + `Escape` dismissal, auto-scrolling `role="log"` conversation stream, refined Welcome hero + Suggested Question cards, `role="status"` typing indicator, sticky mobile-keyboard-safe composer (`15px` mobile font + `40px` touch controls + safe-area padding), and accessible `Skip to main content` landmark navigation.
- **Admin & Embeddable Widget Mobile Polish (`AdminShell.tsx`, `LoginPage.tsx`, `widget-styles.ts`)**: Mobile slide-out admin drawer (`Escape` + `aria-expanded`), `44px` touch login fields, and responsive Shadow DOM widget breakpoints down to `320px` (`320x700` to `1920x1080` verified across all 9 target viewports with zero horizontal overflow).

### Completed in Phase 11
- **Critical QA Security & Isolation Fixes**: Locked `/api/knowledge/*` mutations and private/unverified endpoints behind `requireAdmin` + converted `apps/web` `KnowledgePage.tsx` into a read-only Verified Public Knowledge Explorer; fixed unscoped visitor conversation isolation in `conversation-store.ts`; upgraded `LocalConversationStore` to atomic temp-file writes (`fs.rename`).
- **Automated QA & Golden AI Evaluation (`scripts/qa-dataset.json`, `scripts/test-qa-phase11.mjs`)**: Verified `ai-core` unit checks, 6 Supabase migration checks, 9-category RAG accuracy dataset (personal, technical, projects, internships, recruiter, follow-up, unknown, conflicting CGPA, private isolation), server restart persistence, and strict session isolation across **11/11** suites.
- **QA & API Documentation**: Added [docs/qa-report.md](./docs/qa-report.md) and [docs/api-documentation.md](./docs/api-documentation.md).

### Pending (Upcoming Phases)
- **3D Avatar Upgrade**: Three.js `.glb` + Real-Photo asset rendering upgrade (`apps/web`)
- **Phase 12**: Production deployment & final launch
