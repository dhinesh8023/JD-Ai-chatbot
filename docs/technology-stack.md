# JD-AI — Technology Stack, Third-Party Services & Risk Analysis

## 1. Current & Target Technology Stack

| Layer | Technology | Status in Repo | Purpose |
| --- | --- | --- | --- |
| **Monorepo** | npm Workspaces (Node `v26.14.0`, npm `11.21.3`, TypeScript `^5.8.2`) | **Active** | Unified workspace scripts across `apps/*` and `packages/*` |
| **Public Web (`apps/web`)** | React `19`, TypeScript, Vite `6`, Tailwind CSS `3.4`, Lucide React | **Active** | Futuristic dark-luxury public UI (`:5173`) |
| **3D Avatar Engine** | Three.js, `@react-three/fiber`, `@react-three/drei` | **Planned (Phase 5)** | Interactive `.glb` 3D human avatar, lighting, idle/head/lip-sync |
| **Admin UI (`apps/admin`)** | React, TypeScript, Vite, Tailwind CSS, `@jd-ai/ui` | **Planned (Phase 7)** | Private management console (`:5174`) |
| **Widget (`apps/widget`)** | TypeScript + Vite (Shadow DOM IIFE bundle) | **Planned (Phase 8)** | Zero-conflict embeddable `<script>` chatbot (`:5175`) |
| **Backend (`apps/server`)** | Node.js, Express `5.1`, TypeScript, `zod`, `helmet`, `cors`, `express-rate-limit` | **Active** | Centralized REST API, validation, rate limiting, security (`:5000`) |
| **Document Parsing & Auth** | `pdf-parse`, `mammoth`, `multer`, `bcryptjs`, `jsonwebtoken` | **Planned (Phases 2 & 7)** | PDF/DOCX/TXT extraction & admin auth |
| **Shared Packages** | `@jd-ai/shared`, `@jd-ai/ui`, `@jd-ai/ai-core` | **Active** | Shared contracts, UI primitives, modular AI provider registry |
| **Database & Vector Search** | Supabase PostgreSQL (`@supabase/supabase-js ^2.49.1`) + `pgvector` | **Foundation Active / pgvector Phase 2** | Structured identity tables + semantic vector search + RLS |
| **File Storage** | Supabase Storage | **Planned (Phase 2/5)** | Private bucket for docs; public bucket for photos & `.glb` avatars |
| **Hosting & CI/CD** | Vercel (frontends), Render (`apps/server`), Supabase, GitHub | **Planned (Phase 12)** | Production hosting & automated workflows |

---

## 2. Required Third-Party Services & API Keys (Free-First Options)

All secrets and privileged keys live **exclusively in backend `.env`** (`apps/server`), never in `VITE_*` client variables.

| Service | Role | Free / Low-Cost Option | Paid / Upgrade Option | Environment Variables |
| --- | --- | --- | --- | --- |
| **Supabase** | PostgreSQL, `pgvector`, Storage, Auth | **Free Tier** (500 MB DB, 1 GB Storage) | Pro (\$25/mo) for no inactivity pause | `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` |
| **LLM (Chat Brain)** | Multilingual + RAG generation | **Google Gemini API** (Free tier / low-cost `gemini-2.5-flash`, strong Tamil/Thanglish/Hindi support) or **Groq** | OpenAI (`gpt-4o-mini` / `gpt-4o`) | `AI_PROVIDER`, `AI_MODEL`, `GEMINI_API_KEY`, `OPENAI_API_KEY` |
| **Embeddings** | Vectorizing docs & queries | **Gemini Embeddings** (`text-embedding-004` / `gemini-embedding-001`, 768 dims) | OpenAI `text-embedding-3-small` (1536 dims) | `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` |
| **Speech-to-Text (STT)** | Visitor voice input | **Browser Web Speech API** (Free baseline) | **Groq / OpenAI Whisper** or **Deepgram** (much stronger Tamil/Thanglish accuracy) | `STT_PROVIDER`, `GROQ_API_KEY` / `OPENAI_API_KEY` |
| **Text-to-Speech (TTS)** | AI Twin voice output | **Browser SpeechSynthesis API** (Free baseline) | **Google Cloud TTS** or **ElevenLabs** (expressive voice + viseme timings) | `TTS_PROVIDER`, `GOOGLE_TTS_KEY` / `ELEVENLABS_API_KEY` |
| **3D Avatar Asset** | `.glb` human model | Personally owned / CC-licensed `.glb` in Supabase Storage | Custom commissioned 3D character rig | Managed in Admin Dashboard |
| **Hosting** | Web + API hosting | **Vercel Hobby** + **Render Free** + **GitHub** | Render Starter (\$7/mo) to remove cold starts | Platform deploy configs |

---

## 3. Technical Limitations & Risk Mitigations

| Risk / Limitation | Impact | Mitigation |
| --- | --- | --- |
| **Embedding Dimension Lock-in** | Changing embedding models breaks existing `vector(N)` columns. | Lock dimension in Phase 2 migration (e.g., `768`) and provide an Admin "Re-index All" action. |
| **Thanglish STT Accuracy** | Browser Web Speech struggles with code-mixed Tamil + English. | Pluggable STT adapter supporting Whisper cloud fallback + editable transcript before submit. |
| **3D Lip-Sync & Mobile WebGL** | Basic browser TTS lacks visemes; heavy `.glb` files lag on mobile. | Audio-amplitude mouth blendshape fallback, lazy-loaded Three.js, compressed `.glb` (<5 MB), and Real-Photo fallback. |
| **Scanned PDFs** | `pdf-parse` cannot extract text from image-only PDFs. | Detect empty extractions, mark document `failed` with clear warning in Admin. |
| **Render / Supabase Free Tier Sleep** | Cold-start delays on Render; 7-day inactivity pause on Supabase Free. | Graceful UI wake state on frontend; keep-alive / upgrade path documented for launch. |
| **Workspace `dist/` Sync** | `@jd-ai/web` and `@jd-ai/server` consume compiled `dist/` from `packages/*`. | Run `npm run build:packages` (or watch mode) whenever shared packages change. |

---

## 4. Security & Privacy Controls

1. **Public vs. Private Data Isolation**: Public RAG queries filter strictly on `is_public = true` and `status = 'indexed'`; raw admin docs stay in a private Supabase bucket.
2. **Visitor Session Ownership**: Issue opaque/signed `visitor_token`s validated server-side before returning anonymous `conversations` / `messages`.
3. **Split CORS & Proxy Trust**: Configure `app.set('trust proxy', 1)` for accurate rate limiting behind Render/Vercel, and enforce separate origin allowlists for `apps/admin` vs `apps/web` & `apps/widget`.
4. **Prompt Injection Defense**: Delimit retrieved chunks clearly and enforce non-overridable grounding rules.
5. **Upload Validation**: Verify MIME type, extension, magic bytes, and size limits before extraction or storage.
