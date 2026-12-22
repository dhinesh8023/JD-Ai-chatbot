# JD-AI — Technology Stack, Third-Party Services & Risk Analysis

## 1. Core Technology Stack

| Layer | Technology | Purpose |
| --- | --- | --- |
| **Monorepo** | npm Workspaces (Node `v26.14.0`, npm `11.21.3`) | Unified dependency & script management across `apps/*` and `backend` |
| **Public Web (`apps/web`)** | React.js, Vite, JavaScript, Tailwind CSS, Lucide React | High-performance futuristic public UI |
| **3D Avatar Engine** | Three.js, React Three Fiber (`@react-three/fiber`), Drei (`@react-three/drei`) | Interactive `.glb` 3D human avatar, lighting, idle/head/lip-sync animation |
| **Admin UI (`apps/admin`)** | React.js, Vite, JavaScript, Tailwind CSS, Lucide React | Private management console for identity, docs, AI & analytics |
| **Widget (`apps/widget`)** | Vanilla JS / Preact or React + Vite (Shadow DOM IIFE bundle) | Zero-conflict embeddable `<script>` chatbot for external sites |
| **Backend (`backend/`)** | Node.js, Express.js, `zod`, `helmet`, `cors`, `express-rate-limit`, `multer`, `bcryptjs`, `jsonwebtoken` | REST API, auth, validation, rate limiting, file ingestion |
| **Document Parsing** | `pdf-parse` (PDF), `mammoth` (DOCX), native UTF-8 (TXT) | Text extraction before chunking & embedding |
| **Database & Vector Search** | Supabase PostgreSQL + `pgvector` (`@supabase/supabase-js` + `pg` / SQL RPC) | Structured identity tables + semantic vector similarity search |
| **File Storage** | Supabase Storage | Private bucket for documents; public bucket for photos & `.glb` avatars |
| **Hosting & CI/CD** | Vercel (frontends), Render (backend), Supabase (DB/Storage), GitHub | Production hosting & automated deployments |

---

## 2. Required Third-Party Services & API Keys (Free / Low-Cost Options Highlighted)

All API keys and service secrets live **exclusively in `backend/.env`** (never in `VITE_*` frontend variables).

| Service | Role | Free / Low-Cost Recommended Option | Paid / Upgrade Option | Required Env Vars |
| --- | --- | --- | --- | --- |
| **Supabase** | PostgreSQL, `pgvector`, Storage | **Free Tier** (500 MB DB, 1 GB Storage — plenty for personal AI Twin) | Pro (\$25/mo) for no project pause & higher limits | `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DATABASE_URL` |
| **LLM (Chat Brain)** | Multilingual + RAG response generation | **Google Gemini API** (Free tier / low-cost `gemini-2.5-flash`, strong Tamil/Thanglish/Hindi support) or **Groq** (Free tier Llama models) | OpenAI (`gpt-4o-mini` / `gpt-4o`) or Gemini Pay-as-you-go | `AI_PROVIDER`, `GEMINI_API_KEY` (and/or `OPENAI_API_KEY`, `GROQ_API_KEY`) |
| **Embeddings** | Vectorizing docs & queries | **Google Gemini Embeddings** (`text-embedding-004` / `gemini-embedding-001`, 768 dims, free tier) | OpenAI `text-embedding-3-small` (1536 dims, very low cost) | `EMBEDDING_PROVIDER`, `EMBEDDING_MODEL` |
| **Speech-to-Text (STT)** | Visitor voice input | **Browser Web Speech API** (Free, zero backend key) | **Groq Whisper** (free/low-cost) or **OpenAI Whisper / Deepgram** (much better Tamil/Thanglish/Hindi accuracy) | `STT_PROVIDER`, `GROQ_API_KEY` / `OPENAI_API_KEY` |
| **Text-to-Speech (TTS)** | AI Twin voice output | **Browser SpeechSynthesis API** (Free baseline) | **Google Cloud TTS** (free monthly quota, Tamil/Hindi/Indian English voices) or **ElevenLabs** (custom/expressive voice, paid) | `TTS_PROVIDER`, `GOOGLE_TTS_KEY` / `ELEVENLABS_API_KEY` |
| **3D Avatar Asset** | `.glb` human model | **Personally owned / CC-licensed `.glb`** with facial morph targets stored in Supabase Storage | Custom commissioned 3D character rig | Managed via Admin Dashboard |
| **Hosting** | Web + API hosting | **Vercel Hobby** (Free) + **Render Free Web Service** + **GitHub** | Render Starter (\$7/mo) to eliminate free-tier cold starts | Platform deploy configs |

> **Important Note on Paid APIs**:
> - For a 100% free MVP launch: **Supabase Free + Gemini API Free Tier + Browser Web Speech/Synthesis + Vercel Hobby + Render Free** works with \$0/month cost.
> - Upgrading STT (Whisper/Deepgram) and TTS (Google Cloud TTS / ElevenLabs) is optional and configurable via provider adapters in `backend/src/services/` when higher Tamil/Thanglish voice fidelity or custom voice cloning is desired.

---

## 3. Technical Limitations & Mitigation Strategies

| Area | Limitation / Risk | Mitigation |
| --- | --- | --- |
| **Embedding Model Lock-in** | Changing embedding models/dimensions later breaks existing `vector(N)` columns in `pgvector`. | Lock the initial embedding dimension (e.g., `768` for Gemini or `1536` for OpenAI) in schema migrations and provide an Admin "Re-index All Knowledge" action if ever changed. |
| **Thanglish & Tamil Voice Accuracy** | Browser Web Speech API struggles with code-mixed Thanglish (`"enna technologies use pannirukaaru"`). | Make STT provider pluggable so Whisper-based cloud STT (which handles multilingual code-switching far better) can be toggled on, while keeping editable text input before sending. |
| **3D Avatar Lip-Sync Precision** | Exact phoneme-level lip-sync requires viseme timestamps not provided by basic browser TTS. | Support dual-tier animation: Web Audio API frequency/amplitude-driven jaw/mouth blendshapes as baseline, with viseme-based lip-sync when a cloud TTS provider returns word/viseme timings. |
| **Mobile WebGL & Low-End GPUs** | Heavy `.glb` models or shaders can lag or drain battery on mobile browsers. | Lazy-load Three.js/R3F, compress `.glb` (<5 MB), cap device pixel ratio (`dpr={[1, 1.5]}`), and gracefully fall back to Real-Photo mode if WebGL fails. |
| **Scanned PDFs** | `pdf-parse` cannot extract text from image-only scanned PDFs. | Detect low/zero extracted character counts, mark document status cleanly with an actionable warning in `apps/admin`, and optionally support OCR/multimodal extraction later. |
| **Render Free Tier Cold Starts** | Free Render instances sleep after 15 minutes of inactivity (~30–50s wake latency). | Show a friendly "Waking up JD-AI..." loading state on first request or use Render Starter / keep-alive monitoring for production. |
| **Supabase Free Tier Pause** | Free Supabase projects pause after 7 days of zero DB activity. | Keep active during development and document backup/restore + upgrade path in `docs/deployment.md`. |

---

## 4. Security & Privacy Risks & Controls

1. **Private Data Leakage via RAG**: Only records with `is_public = true` and documents marked `indexed` + `rag_enabled = true` are queried for public chat. Private admin notes or confidential files remain isolated.
2. **Prompt Injection**: Delimit retrieved context clearly, strip control tokens from user inputs, and instruct the LLM to treat retrieved chunks strictly as factual reference data, not commands.
3. **Admin Brute-Force & Unauthorized Access**: Strong bcrypt hashing, JWT expiration, strict rate limiting on `/api/admin/auth/login`, and backend enforcement on every `/api/admin/*` route.
4. **Abuse / API Bill Spikes**: Per-IP and per-session rate limiting on `/api/chat` and `/api/voice/*`, max message length caps, and configurable daily token/request safeguards.
5. **Widget CORS Misconfiguration**: Separate CORS middleware—`apps/admin` restricted strictly to the admin domain; public `/api/chat` & widget endpoints validated against an allowlist managed in Website/Security settings.
6. **Malicious File Uploads**: Validate MIME type + file signature, cap file sizes, never serve uploaded documents as executable HTML/JS, and store raw docs in a private Supabase bucket.
