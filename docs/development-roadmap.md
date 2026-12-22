# JD-AI — Development Roadmap (Phases 1–12)

Each phase must be implemented, verified, and tested before advancing to the next phase.

---

## Phase 1: Project Foundation & Initial UI
- **Goals**: Establish the monorepo structure, shared tooling, environment templates, backend health server, and initial dark-futuristic UI shell for `apps/web`.
- **Deliverables**:
  - Monorepo workspace setup (`package.json`, `.gitignore`, `.env.example`).
  - `backend/` Express skeleton (`server.js`, config, error handler, `/api/health`).
  - `apps/web` React + Vite + Tailwind CSS + Lucide React base shell with JD-AI branding (deep black, charcoal, deep purple, neon magenta, warm gold), responsive layout, hero section, placeholder avatar panel, and chat drawer/panel.
- **Exit Criteria**: `apps/web` (`:5173`) and `backend` (`:5000`) start cleanly and communicate via `/api/health`.

## Phase 2: Database Architecture & Personal Knowledge Management
- **Goals**: Provision Supabase PostgreSQL + `pgvector` + Storage, define schema, enable RLS, and create CRUD APIs for structured personal identity.
- **Deliverables**:
  - `database/schema.sql`, `database/migrations/`, and `database/seed.sql` (including Dhinesh's real project portfolio data).
  - Tables for profile, education, skills, projects, internships, achievements, certifications, documents, `knowledge_chunks` (`vector`), `ai_settings`, `avatar_assets`, `conversations`, `messages`, `admin_users`.
  - Backend CRUD endpoints + automatic structured-record-to-chunk sync service.
  - Document upload & text extraction + chunking + embedding pipeline (`PDF`, `DOCX`, `TXT`) with `processing` / `indexed` / `failed` lifecycle.
- **Exit Criteria**: Uploading a test document and editing a project record persist to Supabase and populate `knowledge_chunks` with valid embeddings.

## Phase 3: AI Brain & RAG Chatbot
- **Goals**: Implement the core Retrieval-Augmented Generation pipeline and real LLM integration.
- **Deliverables**:
  - Query embedding + `pgvector` cosine similarity search + structured fallback lookup.
  - Grounded system prompt builder with strict anti-hallucination guardrails and similarity threshold handling.
  - Conversation memory (session-scoped multi-turn context window persisted in `conversations`/`messages`).
  - `POST /api/chat` endpoint connected to `apps/web` live chat UI (zero hardcoded answers).
- **Exit Criteria**: Visitor questions about projects, skills, and uploaded documents return accurate, grounded answers; unknown topics cleanly report unavailable verified details.

## Phase 4: Multilingual Intelligence & Personality Modes
- **Goals**: Implement Personal, Professional, and Automatic modes alongside English, Tamil, Thanglish, and Hindi support.
- **Deliverables**:
  - Language detection & handling for English, Tamil (`ta`), Thanglish (romanized/code-mixed Tamil+English), Hindi (`hi`), and configurable extra languages.
  - Mode classifier (`auto` -> `personal` vs `professional`) + manual override pills in UI.
  - Fact-preserving multilingual prompting rules so facts remain consistent across languages.
- **Exit Criteria**: Thanglish, Tamil, Hindi, and English queries are answered in the matching language/register while preserving factual accuracy.

## Phase 5: 3D Avatar & Real-Photo Integration
- **Goals**: Build the dual-mode interactive visual identity in `apps/web`.
- **Deliverables**:
  - Three.js + React Three Fiber + Drei 3D avatar viewer with properly licensed/owned `.glb` human avatar, studio lighting, idle animation, subtle cursor-follow head/eye motion, and speaking state hooks.
  - Real-Photo display mode with smooth transition toggle, glowing audio-reactive / speaking indicator, and mobile WebGL performance fallback.
  - Dynamic asset URLs loaded from `avatar_assets` managed via backend/Supabase Storage.
- **Exit Criteria**: Visitors can switch seamlessly between 3D Avatar and Real Photo; both reflect idle and speaking states without blocking UI responsiveness.

## Phase 6: Voice Interaction & Speech Synchronization
- **Goals**: Enable hands-free voice conversation and avatar speaking synchronization.
- **Deliverables**:
  - Microphone permission handling, recording/STT pipeline (configurable browser Web Speech API + cloud STT fallback for Tamil/Thanglish/Hindi accuracy).
  - TTS playback service (configurable provider) with Play, Pause, Stop, mute, language selector, and loading states.
  - Audio amplitude / viseme synchronization driving 3D avatar mouth/head animation and Real-Photo pulse.
- **Exit Criteria**: End-to-end voice question -> STT -> RAG -> TTS -> avatar speaking animation works reliably with clean error recovery if mic access is denied.

## Phase 7: Admin Dashboard & Complete Management System
- **Goals**: Build `apps/admin` (`:5174`) as a secure, full-featured management console backed by real APIs.
- **Deliverables**:
  - Admin login & JWT/session authentication (`admin_users` + bcrypt).
  - Modules: Overview, Personal Info, Knowledge Base inspector, Document Management (upload, status tracking, re-index, delete), Education, Technical Skills, Projects, Internships, Achievements, AI Personality editor, Conversations viewer, Analytics charts, Avatar Management (`.glb` + real photo upload), Voice Configuration, Website Settings, Security Settings (password update, rate-limit/CORS status).
- **Exit Criteria**: Every module performs real DB reads/writes, and changes made in `apps/admin` reflect immediately in `apps/web` and AI responses.

## Phase 8: Embeddable Chatbot Widget
- **Goals**: Build `apps/widget` (`:5175`) for effortless integration into external sites (including `dhinesh-portfolio`).
- **Deliverables**:
  - Standalone JS embed script (`jd-ai-widget.js`) rendering a Shadow DOM isolated floating launcher + expandable chat drawer.
  - Connects to the centralized backend API with origin validation, shared branding, personality mode toggle, and multilingual support.
  - Integration snippet & guide in `apps/admin` / `docs/`.
- **Exit Criteria**: Embedding the script on a static HTML test page (and `dhinesh-portfolio`) renders cleanly without CSS collisions and answers using the same live knowledge base.

## Phase 9: Security & Performance Optimization
- **Goals**: Harden the entire stack for public production traffic.
- **Deliverables**:
  - Strict CORS policies per app/origin, rate limiting on chat/voice/login, input validation, Helmet headers, audit of Supabase RLS policies.
  - Prompt injection hardening and sensitive-data filtering.
  - RAG latency optimization (embedding cache for repeated queries, HNSW index tuning, SSE streaming responses, frontend code-splitting for Three.js).
- **Exit Criteria**: Security checklist passes; unauthorized admin calls return `401/403`; rate limits enforce quotas; 3D bundle loads lazily.

## Phase 10: Premium UI/UX Improvements
- **Goals**: Polish visual craft, micro-interactions, and mobile ergonomics across all three apps.
- **Deliverables**:
  - Glassmorphism surfaces, cinematic lighting, refined typography, smooth transitions, suggested prompt chips, typing/thinking states, and mobile-first chat ergonomics.
  - Accessibility pass (keyboard navigation, ARIA labels, contrast ratios, reduced-motion support).
- **Exit Criteria**: Responsive audit passes across mobile, tablet, and desktop viewports with zero layout overflow.

## Phase 11: Testing & Quality Assurance
- **Goals**: Comprehensive automated and manual verification across functional, RAG, security, and cross-browser scenarios.
- **Deliverables**:
  - Backend unit & integration tests (auth, CRUD, upload validation, RAG retrieval, chat API).
  - RAG factual accuracy evaluation set (English, Tamil, Thanglish, Hindi, negative/unknown-info tests).
  - End-to-end UI tests for visitor chat, voice fallbacks, admin workflows, and widget embedding.
  - `docs/api-documentation.md` finalized and verified against live endpoints.
- **Exit Criteria**: All test suites pass with zero critical or high-severity defects.

## Phase 12: Production Deployment & Final Launch
- **Goals**: Deploy all apps and services cleanly to production and verify live operations.
- **Deliverables**:
  - `docs/deployment.md` runbook.
  - Backend deployed on **Render** with production env vars and health monitoring.
  - `apps/web`, `apps/admin`, and `apps/widget` deployed on **Vercel** with custom domains/CORS origins configured.
  - Production Supabase DB migrated, RLS verified, initial admin account & knowledge base seeded, and widget embedded on `dhinesh-portfolio`.
- **Exit Criteria**: Live end-to-end smoke test passes (public chat, voice, 3D/photo avatar, admin update -> instant AI reflection, embedded widget).

---

## Testing & Deployment Strategy Summary

- **Testing Pyramid**:
  1. *Unit Tests*: Chunking logic, file type/magic-byte validation, language/mode router, prompt builder.
  2. *Integration Tests*: Express routes with test DB/mocks, auth middleware, document ingestion pipeline, RAG retrieval threshold behavior.
  3. *AI/RAG Evaluation*: Golden Q&A dataset covering Dhinesh's projects (e.g., Campus Lost and Found), skills, education, Thanglish queries, and out-of-scope queries (verifying strict refusal to hallucinate).
  4. *E2E & Visual QA*: Desktop + mobile viewport testing, WebGL fallback testing, mic-denied error handling, and Shadow DOM widget isolation testing.
- **Deployment Topology**:
  - **GitHub Monorepo** -> CI checks (lint, unit tests, build verification on `apps/web`, `apps/admin`, `apps/widget`, `backend`).
  - **Vercel** -> Independent project deployments for `apps/web`, `apps/admin`, and `apps/widget` (CDN-served static/SPA builds).
  - **Render** -> Node.js web service for `backend/` (keeps secrets safe, handles long-running doc parsing & streaming).
  - **Supabase** -> Managed PostgreSQL + `pgvector` + Storage.
