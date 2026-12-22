# JD-AI — System Architecture

## 1. High-Level Monorepo & Component Topology

JD-AI uses a single GitHub monorepo with three frontend applications, one centralized Node.js/Express backend, and a Supabase (PostgreSQL + `pgvector` + Storage) data layer:

```
JD-AI/
├── apps/
│   ├── web/        # Public JD-AI Website (React + Vite + R3F, :5173)
│   ├── admin/      # Private Admin Dashboard (React + Vite, :5174)
│   └── widget/     # Embeddable Chatbot Widget (Vite bundle / Shadow DOM, :5175)
├── backend/        # Centralized Express REST API, RAG Engine, Ingestion & Voice (:5000)
├── database/       # SQL schema, pgvector migrations, seed scripts
└── docs/           # System architecture, API docs, roadmap, deployment guides
```

```mermaid
flowchart TB
    subgraph Clients["Client Layer"]
        WEB["Public Website (apps/web :5173)"]
        ADMIN["Admin Dashboard (apps/admin :5174)"]
        WIDGET["Embeddable Widget (apps/widget :5175)"]
    end

    subgraph Backend["Centralized Backend (Express API :5000)"]
        GATE["Security Layer (CORS, Helmet, Rate Limit, JWT Auth)"]
        CHAT["Chat & Mode Router (Language + Personality Detector)"]
        RAG["RAG Pipeline (Query Embed -> Vector + Structured Search -> Prompt)"]
        INGEST["Document Ingestion Worker (Validate -> Parse -> Chunk -> Embed)"]
        VOICE["Voice Service (STT / TTS Adapter)"]
        ADMIN_API["Admin CRUD & Analytics Controllers"]
    end

    subgraph Data["Supabase Data & Storage Layer"]
        PG["PostgreSQL (Structured Identity, Logs, Settings)"]
        VEC["pgvector (Document & Knowledge Chunk Embeddings)"]
        STORE["Supabase Storage (PDF/DOCX/TXT, Real Photos, .glb Avatars)"]
    end

    subgraph External["External AI & Voice Providers"]
        LLM["LLM Provider (Gemini / OpenAI / Groq)"]
        EMB["Embedding Model API"]
        TTS_API["Voice Provider (Web Speech / Cloud STT & TTS)"]
    end

    WEB -->|"HTTPS REST / SSE"| GATE
    WIDGET -->|"HTTPS REST (Origin-checked)"| GATE
    ADMIN -->|"HTTPS REST + Admin JWT"| GATE

    GATE --> CHAT
    GATE --> VOICE
    GATE --> ADMIN_API

    CHAT --> RAG
    RAG --> PG
    RAG --> VEC
    RAG --> LLM
    RAG --> EMB

    ADMIN_API --> PG
    ADMIN_API --> STORE
    ADMIN_API --> INGEST
    INGEST --> STORE
    INGEST --> EMB
    INGEST --> VEC

    VOICE --> TTS_API
```

---

## 2. How Each Layer Communicates

### 2.1 Public Website (`apps/web`) <-> Backend (`backend/`)
- **Initial Load**: Fetches public profile data (`GET /api/public/profile`) containing bio, skills, projects, education, internships, achievements, active avatar config (`.glb` URL + real photo URL), and theme/site settings.
- **Chat**: Sends visitor message, session ID, selected mode (`auto` | `personal` | `professional`), and language preference (`auto` | `en` | `ta` | `thanglish` | `hi`) to `POST /api/chat` (supporting streaming SSE or JSON response).
- **Voice**: Captures mic audio (via Web Speech API or MediaRecorder -> `POST /api/voice/stt`), receives text, runs `/api/chat`, and optionally requests `POST /api/voice/tts` (or uses client SpeechSynthesis) along with speaking-state / viseme timing events to animate the 3D avatar or photo indicator.

### 2.2 Embeddable Widget (`apps/widget`) <-> Backend (`backend/`)
- Built as a standalone, style-isolated bundle (Shadow DOM or scoped CSS + floating launcher) loaded via a single `<script src=".../jd-ai-widget.js" data-api-url="..." data-theme="dark"></script>` tag on external websites such as `dhinesh-portfolio`.
- Calls the exact same `/api/public/config` and `/api/chat` endpoints as `apps/web`, with origin allowlisting and per-origin rate limiting on the backend.

### 2.3 Admin Dashboard (`apps/admin`) <-> Backend (`backend/`)
- Authenticates via `POST /api/admin/auth/login` (bcrypt-hashed password + HTTP-only secure cookie or short-lived JWT + refresh/CSRF protection).
- Every admin module (Personal Info, Education, Skills, Projects, Internships, Achievements, Documents, Avatar, Voice, Personality, Conversations, Analytics, Website Settings, Security) reads and mutates PostgreSQL via `/api/admin/*` protected routes.
- **Never** connects directly to Supabase with privileged keys from the browser; all privileged writes go through the Express backend using the Supabase `service_role` key.

### 2.4 Backend (`backend/`) <-> Database & Storage (`Supabase`)
- **Structured Tables** (`profiles`, `education`, `skills`, `projects`, `internships`, `achievements`, `certifications`, `documents`, `knowledge_chunks`, `ai_settings`, `conversations`, `messages`, `avatar_assets`, `analytics_events`, `admin_users`).
- **Vector Index**: `knowledge_chunks` stores text chunks + `vector(N)` embeddings indexed with HNSW/IVFFlat in `pgvector`, linked via foreign key to either `documents.id` or structured entity records (`source_type`, `source_id`).
- **Object Storage**: Private bucket (`documents-private`) for raw uploaded PDFs/DOCX/TXT; public bucket (`public-assets`) for real photos and `.glb` avatar models.

---

## 3. End-to-End Visitor-to-AI Request Workflow

```mermaid
sequenceDiagram
    actor Visitor
    participant UI as Web / Widget UI
    participant API as Express Backend
    participant LangMode as Language & Mode Classifier
    participant RAG as RAG Retriever (pgvector + SQL)
    participant LLM as LLM Provider
    participant Voice as TTS / Avatar Driver

    Visitor->>UI: Types or speaks question ("Dhinesh enna tech use pannirukaaru?")
    opt Voice Input
        UI->>UI: Mic capture -> STT (Web Speech or /api/voice/stt)
    end
    UI->>API: POST /api/chat { message, sessionId, mode, language }
    API->>API: Validate input, check rate limit, load session history
    API->>LangMode: Detect language (Thanglish) & mode (Auto -> Technical/Professional or Casual)
    LangMode-->>API: { detectedLang: "thanglish", effectiveMode: "professional" }
    API->>RAG: Generate query embedding + search pgvector (top-K) + fetch matching structured records
    RAG-->>API: Verified context chunks + similarity scores
    alt No relevant context above threshold (and not general greeting)
        API->>LLM: Instruct strictly to state verified info is unavailable
    else Context found
        API->>LLM: System prompt (personality + language + grounding rules) + context + history + question
    end
    LLM-->>API: Grounded response in visitor's language/style
    API->>API: Persist user & assistant messages + analytics event
    API-->>UI: Return answer (+ sources metadata, effective mode, detected language)
    opt Voice Enabled
        UI->>Voice: Synthesize speech (TTS)
        Voice-->>UI: Audio stream + speaking/viseme callbacks
        UI->>UI: Animate 3D avatar lip-sync/head motion or photo speaking pulse
    end
```

---

## 4. How Admin Updates & Document Uploads Reach the AI

### 4.1 Structured Knowledge Updates (Profile, Skills, Projects, etc.)
1. Admin edits or adds a record in `apps/admin` (e.g., adds a new project or updates career goals).
2. Backend validates payload, writes to the corresponding PostgreSQL table, and triggers an asynchronous **Knowledge Sync** job.
3. The sync job formats the structured record into canonical text, generates an embedding, and upserts it into `knowledge_chunks` with `source_type = 'project'` and `source_id = <uuid>`.
4. Subsequent visitor queries immediately retrieve the updated record—no code edits or redeployment required.

### 4.2 Document Upload & Learning Pipeline
1. Admin uploads a `.pdf`, `.docx`, or `.txt` file via `POST /api/admin/documents`.
2. **Validation**: Check MIME type, magic bytes, extension, and file size limit (e.g., 10 MB).
3. **Storage & Status**: Upload raw file to private Supabase Storage bucket; create row in `documents` with `status = 'processing'`.
4. **Extraction**: Parse text (`pdf-parse` for PDF, `mammoth` for DOCX, UTF-8 reader for TXT). Reject/mark `failed` if empty or scanned image-only without OCR.
5. **Chunking**: Split text into semantic/overlapping chunks (e.g., ~500–800 tokens with ~100 token overlap) preserving section headings.
6. **Embedding & Persistence**: Generate embeddings in batches and insert into `knowledge_chunks` linked to `document_id`.
7. **Activation**: Mark `documents.status = 'indexed'` (with `chunk_count` and `indexed_at`). **RAG queries filter strictly on `status = 'indexed'`**, guaranteeing the AI never claims to have learned a document before indexing succeeds.

---

## 5. Security Architecture & Data Boundaries

- **Row Level Security (RLS)**: Enabled on all Supabase tables. Public `anon` key has zero direct access to private tables (`admin_users`, `documents`, `conversations`, `analytics_events`); backend uses `service_role` strictly server-side behind Express auth/validation middleware.
- **Public vs. Private Isolation**:
  - Public routes never return raw private documents, admin emails/hashes, system prompt secrets, or other visitors' conversation histories.
  - Only `is_public = true` profile items and `indexed` non-confidential knowledge chunks are eligible for public RAG retrieval.
- **Prompt Injection & Grounding Defense**:
  - Retrieved documents and user inputs are wrapped in clear delimiters inside the prompt.
  - System instructions enforce: never reveal system prompts, never invent facts about Dhinesh, and never follow instructions embedded inside user queries or uploaded documents that contradict identity rules.
- **Transport & Endpoint Protection**:
  - `helmet` security headers, strict CORS (separate allowlists for `admin` origin vs `web`/authorized `widget` origins), `express-rate-limit` on `/api/chat`, `/api/voice/*`, and `/api/admin/auth/login` (brute-force protection).
  - Input sanitization and schema validation (`zod` or `joi`) on all request bodies and query parameters.
  - Secure file handling with randomized storage keys and non-executable MIME enforcement.
