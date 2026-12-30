# JD-AI — System Architecture

## 1. Monorepo & Component Topology

JD-AI is a **TypeScript npm-workspaces monorepo** anchored by a single centralized Express backend (`apps/server`) and Supabase (`PostgreSQL` + `pgvector` + `Storage`).

### Existing (Phase 1) + Planned Target Structure

```text
JD-AI/
├── apps/
│   ├── web/            # [Existing] Public JD-AI Website (React + TS + Vite + Tailwind, :5173)
│   ├── server/         # [Existing] Centralized Express + TS API, RAG, Ingestion & Voice (:5000)
│   ├── admin/          # [Planned Phase 7] Private Admin Dashboard (React + TS + Vite, :5174)
│   └── widget/         # [Planned Phase 8] Embeddable Shadow-DOM Chatbot Widget (:5175)
├── packages/
│   ├── shared/         # [Existing] @jd-ai/shared — Types, API contracts, constants
│   ├── ui/             # [Existing] @jd-ai/ui — Reusable Tailwind React primitives
│   └── ai-core/        # [Existing] @jd-ai/ai-core — Provider registry, adapters, prompt builder
├── supabase/
│   ├── migrations/     # [Existing] 0001_initial_foundation.sql + future pgvector/admin migrations
│   └── functions/      # [Reserved] Edge Functions
├── scripts/            # [Existing] Automated verification scripts (check-health.mjs)
└── docs/               # [Existing] Audit, architecture, roadmap, technology stack
```

```mermaid
flowchart TB
    subgraph Clients["Client Applications"]
        WEB["Public Website (apps/web :5173)\nChat + Avatar + Portfolio"]
        ADMIN["Admin Dashboard (apps/admin :5174)\nPlanned Phase 7"]
        WIDGET["Embeddable Widget (apps/widget :5175)\nPlanned Phase 8"]
    end

    subgraph Packages["Shared Monorepo Packages"]
        SHARED["@jd-ai/shared\nContracts & Constants"]
        UI["@jd-ai/ui\nReusable UI Primitives"]
        AICORE["@jd-ai/ai-core\nAIProviderRegistry & PromptBuilder"]
    end

    subgraph Backend["Centralized Backend (apps/server :5000)"]
        SEC["Security Gate\nHelmet, Split CORS, Rate Limit, Zod, Admin Auth"]
        CHAT["Chat & Mode/Lang Router\nEnglish / Tamil / Thanglish / Hindi"]
        RAG["RAG Engine\nQuery Embed -> pgvector + SQL Search -> Grounded LLM"]
        INGEST["Document Ingestion Pipeline\nValidate -> Store -> Parse -> Chunk -> Embed"]
        VOICE["Voice Adapter Service\nConfigurable STT & TTS + Viseme Metadata"]
        CRUD["Identity, Settings & Analytics APIs"]
    end

    subgraph Data["Supabase Platform"]
        PG["PostgreSQL\nProfiles, Projects, Skills, Conversations, Settings"]
        VEC["pgvector\nknowledge_chunks (Indexed Embeddings)"]
        STORE["Supabase Storage\nPrivate Docs + Public Photos & .glb Avatars"]
        AUTH["Supabase Auth\nUser / Admin Identity"]
    end

    subgraph External["Configurable External AI & Voice"]
        LLM["LLM Provider\nGemini / OpenAI / Groq"]
        EMB["Embedding Provider\nGemini / OpenAI Embeddings"]
        SPEECH["Voice Providers\nWeb Speech / Whisper / Cloud TTS"]
    end

    WEB --> SHARED
    WEB --> UI
    ADMIN -.-> SHARED
    ADMIN -.-> UI
    BACKEND_PKG["apps/server"] --- SHARED
    BACKEND_PKG --- AICORE

    WEB -->|"HTTPS REST / SSE"| SEC
    ADMIN -.->|"HTTPS REST + Admin JWT"| SEC
    WIDGET -.->|"HTTPS REST (Origin-Checked)"| SEC

    SEC --> CHAT
    SEC --> VOICE
    SEC --> CRUD

    CHAT --> RAG
    RAG --> AICORE
    RAG --> PG
    RAG --> VEC
    AICORE --> LLM
    RAG --> EMB

    CRUD --> PG
    CRUD --> STORE
    CRUD --> AUTH
    CRUD --> INGEST
    INGEST --> STORE
    INGEST --> EMB
    INGEST --> VEC

    VOICE --> SPEECH
```

---

## 2. Module Boundaries & Communication

### 2.1 Independent Frontend Modules (`apps/web`)
- **Chat Module (`src/modules/chat/`)**: Owns message history state, personality mode (`auto` | `personal` | `professional`), language preference (`auto` | `en` | `ta` | `thanglish` | `hi`), and REST/SSE API communication. Emits lightweight state events (`onAvatarStateChange`) without importing any Three.js or avatar rendering code.
- **3D Talking Personal Photo Module (`src/modules/avatar/`)**: Owns `animationState` (`idle` | `listening` | `thinking` | `speaking`), calibrated portrait facial landmarks, and Three.js / GLSL 3D depth-relief rendering (`ThreeTalkingPortrait.tsx`) driven by Dhinesh Jayavel's real uploaded personal photograph (`dhinesh-portrait.jpg`) with blinking, eye gaze, subtle head movement, **Play / Pause / Mute** controls, and live TTS lip-sync.
- **Workspace Orchestrator (`WorkspacePage.tsx`)**: Connects Chat events and Voice playback state to Avatar animations.

### 2.2 Public Website & Widget (`apps/web` & `apps/widget`) <-> `apps/server`
- Public clients call `GET /api/health`, `GET /api/public/profile` (Phase 2), `GET /api/avatar/config`, `GET /api/chat/status`, and `POST /api/chat`.
- `apps/widget` renders inside a Shadow DOM container via `<script src=".../jd-ai-widget.js" ...></script>` so host-site CSS (e.g., `dhinesh-portfolio`) never collides with widget styles.

### 2.3 Admin Dashboard (`apps/admin`) <-> `apps/server`
- Authenticates via admin login (`POST /api/admin/auth/login`) and manages structured personal records, uploaded documents (`PDF`, `DOCX`, `TXT`), uploaded personal portrait photograph (`POST /api/admin/avatar/photo`), AI system prompts, voice configuration, conversation logs, and analytics.
- **All privileged database and storage writes run exclusively through `apps/server` using `SUPABASE_SERVICE_ROLE_KEY`.**

---

## 3. End-to-End Visitor-to-AI Request Workflow

```mermaid
sequenceDiagram
    actor Visitor
    participant UI as Web / Widget UI
    participant API as Express Server (apps/server)
    participant Router as Language & Mode Router
    participant RAG as RAG Retriever (pgvector + SQL)
    participant LLM as AIProvider (ai-core)
    participant Voice as TTS / Avatar Stage

    Visitor->>UI: Types or speaks ("Dhinesh enna projects pannirukaaru?")
    opt Voice Input (Phase 6)
        UI->>Voice: Mic capture -> STT (Web Speech / /api/voice/stt)
        Voice-->>UI: Transcribed text
    end
    UI->>API: POST /api/chat { message, conversationId, sessionId, mode, language }
    API->>API: Rate limit + Zod validation + verify session ownership
    API->>Router: Detect language (Thanglish) & effective mode (Professional/Personal)
    Router-->>API: { detectedLanguage: "thanglish", effectiveMode: "professional" }
    API->>RAG: Embed query -> cosine search knowledge_chunks (status='indexed', is_public=true)
    RAG-->>API: Top-K verified context chunks + scores
    alt No verified context above threshold
        API->>LLM: Grounded prompt instructing explicit refusal to invent facts
    else Verified context retrieved
        API->>LLM: Grounded system prompt + retrieved chunks + history + user query
    end
    LLM-->>API: Grounded answer in visitor's language & tone
    API->>API: Persist user & assistant messages + analytics event
    API-->>UI: Return reply (+ sources, detectedLanguage, effectiveMode)
    opt Voice Output Enabled (Phase 6)
        UI->>Voice: Synthesize TTS audio -> drive 3D lip-sync or Photo pulse
    end
```

---

## 4. Knowledge Sync & Document Learning Pipeline

1. **Structured Identity Updates**: Saving a project, skill, bio, education, internship, or achievement in `apps/admin` updates PostgreSQL and enqueues a background sync that converts the record into canonical text, generates an embedding, and upserts it into `knowledge_chunks`.
2. **Document Upload Pipeline (`PDF`, `DOCX`, `TXT`)**:
   - Validate MIME type, extension, magic bytes, and max file size.
   - Upload raw file to private Supabase Storage bucket and insert a `documents` row with `status = 'processing'`.
   - Extract text (`pdf-parse` / `mammoth` / UTF-8), split into overlapping semantic chunks, generate vector embeddings, and store in `knowledge_chunks` linked to `document_id`.
   - Update `documents.status = 'indexed'` only after all chunks are persisted. RAG queries filter strictly on `status = 'indexed'`.

---

## 5. Security Boundaries

- **Supabase RLS**: Enabled across all tables; browser clients never receive `SUPABASE_SERVICE_ROLE_KEY`.
- **Session Ownership**: Public anonymous sessions use opaque/signed `visitor_token` verification on the backend before returning conversation history.
- **Split CORS & Rate Limiting**: Separate origin allowlists for `apps/admin` vs `apps/web` and authorized `apps/widget` domains; `app.set('trust proxy', 1)` enabled for accurate client IP rate limiting behind Render/Vercel proxies.
- **Prompt Injection Defense**: Strict XML/text delimiters around retrieved chunks, input length limits, and non-overridable grounding instructions.
