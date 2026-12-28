# JD-AI — Development Roadmap (Phases 0–12)

Each phase follows a strict gate: **IMPLEMENT → TEST → RUN → PREVIEW → VERIFY → DOCUMENT → COMMIT → PUSH → WAIT FOR APPROVAL**.

---

## Phase 0: Repository Audit & Architecture Review *(Current Verification Gate)*
- **Goals**: Audit `https://github.com/dhinesh8023/JD-Ai-chatbot`, align architecture/tech-stack/roadmap docs with the real TypeScript monorepo, identify risks, and finalize reuse vs. modification plans before Phase 2.
- **Deliverables**: `docs/project-audit.md`, updated `docs/architecture.md`, `docs/development-roadmap.md`, `docs/technology-stack.md`.

## Phase 1: Project Foundation & Initial UI *(Completed @ `f76f68c`)*
- **Delivered**:
  - npm workspaces monorepo (`apps/web`, `apps/server`, `packages/shared`, `packages/ui`, `packages/ai-core`, `supabase/`, `scripts/`, `docs/`).
  - Express 5 + TypeScript server with Helmet, CORS, rate limit, Zod validation, centralized errors, `/api/health`, `/api/dashboard/overview`, `/api/chat/status`, `/api/avatar/config`.
  - `supabase/migrations/0001_initial_foundation.sql` (profiles, preferences, sessions, conversations, messages, chat summaries, RLS) and `0002_knowledge_documents_and_system_settings.sql` (`knowledge_documents`, `system_settings`, RLS).
  - React 19 + Tailwind CSS dark-luxury UI with independent `ChatWorkspace` (welcome screen, 6 starter questions, conversation sidebar, `+ New Chat`, `Clear`), `AvatarStage`, and live `DashboardPage`.

## Phase 2: Database Architecture & Personal Knowledge Management
- **Goals**: Connect live Supabase project, enable `pgvector`, create structured identity & knowledge tables, build CRUD APIs, and implement document ingestion.
- **Deliverables**:
  - `supabase/migrations/0002_knowledge_and_pgvector.sql` (`pgvector` extension, `education`, `skills`, `projects`, `internships`, `achievements`, `certifications`, `documents`, `knowledge_chunks`, vector similarity RPC).
  - `supabase/seed.sql` with verified Dhinesh Jayavel portfolio/project records.
  - Backend Knowledge CRUD endpoints + automatic record-to-chunk embedding sync.
  - Document upload & extraction pipeline (`pdf-parse`, `mammoth`, UTF-8) with `processing` → `indexed` / `failed` status integrity.
  - Live `Identity Profile` & `Preferences` pages connected to Supabase.

## Phase 3: AI Brain & RAG Chatbot
- **Goals**: Wire real LLM inference, query embedding, `pgvector` semantic search, and persistent multi-turn conversations.
- **Deliverables**:
  - Live `GeminiProviderAdapter` (and `OpenAIProviderAdapter`) chat + embedding calls in `@jd-ai/ai-core`.
  - Hybrid RAG retriever (`pgvector` cosine similarity + structured record fallback + similarity threshold gate).
  - Grounded anti-hallucination prompt engineering & prompt-injection delimiters.
  - Persistent `conversations` & `messages` storage with signed visitor session tokens and optional SSE streaming.

## Phase 4: Multilingual Intelligence & Personality Modes
- **Goals**: Support Personal, Professional, and Automatic modes across English, Tamil, Thanglish, and Hindi.
- **Deliverables**:
  - Language detection & Thanglish normalization/handling (`en`, `ta`, `thanglish`, `hi`, configurable extra languages).
  - Mode classifier (`auto` → `personal` vs `professional`) + manual UI override.
  - Fact-preserving multilingual evaluation checks.

## Phase 5: 3D Avatar & Real-Photo Integration
- **Goals**: Replace Phase 1 `AvatarStage` placeholder with a real interactive 3D avatar and uploaded photo switcher.
- **Deliverables**:
  - Three.js + `@react-three/fiber` + `@react-three/drei` lazy-loaded `.glb` human avatar with studio lighting, idle animation, subtle cursor tracking, and mouth/head animation hooks.
  - Real-Photo display mode with smooth transition and speaking pulse indicator.
  - WebGL fallback on low-end mobile devices and dynamic `avatar_assets` loading from Supabase Storage.

## Phase 6: Voice Interaction & Speech Synchronization
- **Goals**: Hands-free microphone STT, configurable TTS playback, and avatar speech synchronization.
- **Deliverables**:
  - Microphone capture & permission error handling + configurable STT (Web Speech API baseline + cloud Whisper adapter for Tamil/Thanglish/Hindi accuracy).
  - TTS service + Play/Pause/Stop/Mute controls and loading indicators.
  - Web Audio amplitude / viseme callbacks driving 3D avatar lip-sync and Real-Photo indicator.

## Phase 7: Admin Dashboard & Complete Management System (`apps/admin`)
- **Goals**: Build `apps/admin` (`:5174`) as a secure private console backed by real Express APIs and Supabase.
- **Deliverables**:
  - Admin authentication (`admin_users`, bcrypt, JWT/cookie session, strict admin CORS).
  - Full modules: Overview, Personal Info, Knowledge Base inspector, Document Management, Education, Technical Skills, Projects, Internships, Achievements, AI Personality editor, Conversations viewer, Analytics charts, Avatar Asset manager, Voice Configuration, Website Settings, Security Settings.

## Phase 8: Embeddable Chatbot Widget (`apps/widget`)
- **Goals**: Build a lightweight `<script>` embeddable widget (`:5175`) for external websites such as `dhinesh-portfolio`.
- **Deliverables**:
  - Shadow DOM isolated floating launcher + drawer bundle (`jd-ai-widget.js`).
  - Origin-allowlisted `/api/chat` integration with shared branding, personality modes, and multilingual support.

## Phase 9: Security & Performance Optimization
- **Goals**: Production hardening across API, database, AI prompts, and frontend bundles.
- **Deliverables**:
  - `trust proxy` configuration, split CORS (`admin` vs `web`/`widget`), route-specific rate limits, Supabase RLS audit, upload hardening.
  - Query embedding cache, HNSW index tuning, SSE streaming, and Three.js code splitting.

## Phase 10: Premium UI/UX Polish
- **Goals**: Refine visual design, motion, accessibility, and mobile ergonomics across `web`, `admin`, and `widget`.
- **Deliverables**:
  - Keyboard navigation, ARIA audit, reduced-motion support, polished micro-interactions, zero mobile overflow.

## Phase 11: Testing & Quality Assurance
- **Goals**: Automated and manual test coverage across backend, RAG accuracy, security, and E2E UI.
- **Deliverables**:
  - Unit & integration test suite, golden multilingual RAG accuracy tests, E2E browser verification, and `docs/api-documentation.md`.

## Phase 12: Production Deployment & Final Launch
- **Goals**: Deploy and smoke-test the full platform in production.
- **Deliverables**:
  - `docs/deployment.md`, Render deployment for `apps/server`, Vercel deployments for `apps/web`, `apps/admin`, and `apps/widget`, Supabase production migrations, and live widget embed on `dhinesh-portfolio`.
