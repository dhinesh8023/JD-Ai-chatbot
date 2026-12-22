# JD-AI — Personal AI Twin: Project Overview

## 1. Vision & Purpose

**JD-AI** is an intelligent, interactive digital identity representing **Dhinesh Jayavel**. Unlike a static portfolio or a generic rule-based FAQ bot, JD-AI functions as a **Personal AI Twin** grounded strictly in verified personal data, structured career records, and uploaded documents.

Visitors—including recruiters, hiring managers, collaborators, peers, and friends—can visit the JD-AI web application (or interact via the embeddable widget on external sites such as `dhinesh-portfolio`) to ask natural-language or voice questions and receive accurate, context-aware, multilingual answers represented through either an interactive **3D Avatar** or Dhinesh's **Real Photo**.

---

## 2. Inspection of Current Workspace & Project State

An inspection of `C:\Users\jsury\.gemini\antigravity\scratch` was performed prior to planning:

| Check | Observation |
| --- | --- |
| **Active Workspace** | None set in the current session. |
| **Existing `JD-AI` Directory** | Not present in `C:\Users\jsury\.gemini\antigravity\scratch\`. This is a greenfield initialization under `scratch/JD-AI`. *(If an existing `JD-AI` repo lives elsewhere on disk, open it as the active workspace before Phase 1.)* |
| **Local Toolchain** | Node.js `v26.14.0`, npm `11.21.3`, Git `2.55.0.windows.2`. |
| **Related Sibling Projects in `scratch/`** | `dhinesh-portfolio`, `campus-lost-and-found-2.0`, `careerpilot-ai`, `drive-legal-ai`, `jayavel-business-platform`, `vayalvetri-ai`. These can later provide real project metadata for seeding JD-AI's knowledge base and serve as a real host target (`dhinesh-portfolio`) for testing the embeddable widget. |

### Feature Status Matrix (Pre-Phase 1)

| Component | Status | Notes |
| --- | --- | --- |
| `docs/` Master Blueprint & Planning | **In Progress / Initialized** | Architecture, stack, and 12-phase roadmap documented. |
| `apps/web` (Public Website) | **Not Started** | Scheduled for Phase 1, 5, 6, 10. |
| `apps/admin` (Admin Dashboard) | **Not Started** | Scheduled for Phase 7 (with early API support in Phase 2). |
| `apps/widget` (Embeddable Widget) | **Not Started** | Scheduled for Phase 8. |
| `backend/` (Express API + RAG + Voice) | **Not Started** | Scheduled for Phases 1–4, 6, 9. |
| `database/` (Supabase Postgres + pgvector) | **Not Started** | Scheduled for Phase 2. |

---

## 3. Core System Pillars

JD-AI unifies five front-facing and management experiences behind a **single centralized backend and knowledge database**:

1. **Public JD-AI Website (`apps/web`, `localhost:5173`)**:
   - Futuristic dark-luxury UI (deep black, charcoal, deep purple, neon magenta, warm gold).
   - Live AI Twin chat (text + voice), 3D/Real-Photo avatar switcher, personality mode toggle, language controls, and structured showcase of skills, projects, education, internships, achievements, and contact links.
2. **Intelligent AI Chatbot & RAG Engine (`backend/`)**:
   - Grounded strictly in verified database records and embedded document chunks (`pgvector`).
   - Refuses to fabricate facts; explicitly states when verified details are unavailable.
   - Supports **Personal**, **Professional**, and **Automatic** communication modes.
   - Supports **English**, **Tamil**, **Thanglish** (code-mixed Tamil/English), **Hindi**, and configurable additional languages.
3. **Interactive 3D & Real-Photo Avatar**:
   - Smooth toggle between an interactive Three.js / React Three Fiber 3D human avatar (idle, head/eye motion, speaking/lip-sync animation) and Dhinesh's uploaded real photo (with animated speaking indicator).
   - Assets are dynamically served and replaceable via the Admin Dashboard.
4. **Private Admin Dashboard (`apps/admin`, `localhost:5174`)**:
   - Authenticated control center to manage biography, education, skills, projects, internships, achievements, certifications, career goals, documents (PDF/DOCX/TXT), avatar assets, voice settings, AI personality prompts, conversation logs, and analytics.
   - All updates re-index into PostgreSQL/`pgvector` automatically without code edits or redeployment.
5. **Embeddable AI Chatbot Widget (`apps/widget`, `localhost:5175`)**:
   - Lightweight `<script>` integration for external websites (e.g., `dhinesh-portfolio`).
   - Shares the same centralized backend, RAG knowledge base, branding, personality modes, and multilingual support.

---

## 4. Non-Negotiable Grounding & Quality Principles

- **Zero Hallucination Policy**: System prompts, retrieval thresholds, and citation/source checks ensure JD-AI only states verified facts about Dhinesh Jayavel.
- **Ingestion Integrity**: Uploaded documents must pass validation, text extraction, chunking, and embedding generation before being marked `indexed` and exposed to RAG search.
- **Real Operations Only**: Every admin form, toggle, upload, and chart connects to real REST endpoints and PostgreSQL persistence—no mock-only UI buttons.
- **Security by Default**: Strict separation between public read/chat endpoints and authenticated admin endpoints; Supabase RLS enabled; all secrets kept strictly in backend `.env`.
