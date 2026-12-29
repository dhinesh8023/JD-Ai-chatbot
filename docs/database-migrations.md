# JD-AI — Supabase Database Migrations & Backup Strategy

JD-AI uses **Supabase PostgreSQL** with **pgvector**, **Row Level Security (RLS)**, and **Supabase Storage**.

---

## 1. Migration Execution Order

Apply every SQL file inside `supabase/migrations/` in exact numeric order inside the **Supabase SQL Editor** (or via `supabase db push`):

1. [0001_initial_foundation.sql](../supabase/migrations/0001_initial_foundation.sql)  
   - Creates `user_profiles`, `user_preferences`, `user_sessions`, `conversations`, `messages`, `chat_history_summaries` with foreign keys, updated-at triggers, and base RLS policies.
2. [0002_knowledge_documents_and_system_settings.sql](../supabase/migrations/0002_knowledge_documents_and_system_settings.sql)  
   - Creates `knowledge_documents` & `system_settings` tables with public/admin RLS policies.
3. [0003_personal_knowledge_and_pgvector.sql](../supabase/migrations/0003_personal_knowledge_and_pgvector.sql)  
   - Enables `vector` (`pgvector`) extension, creates `knowledge_items` (13 categories) and `knowledge_chunks` (`vector(768)` + HNSW index), creates `match_knowledge_chunks(...)` RPC, and provisions private `knowledge-documents` Storage bucket.
4. [0004_conversation_memory_and_feedback.sql](../supabase/migrations/0004_conversation_memory_and_feedback.sql)  
   - Adds `active_topic`, `last_detected_language`, `memory_enabled`, `follow_up_suggestions`, `feedback`, `regenerated_from_id`, and `visitor_memory_profiles` isolated session table.
5. [0005_admin_dashboard_and_security.sql](../supabase/migrations/0005_admin_dashboard_and_security.sql)  
   - Adds `admin_users`, `admin_sessions`, `admin_audit_logs` tables (strictly locked behind `service_role` RLS so public anon keys can never query admin tables).
6. [0006_security_rls_and_storage_hardening.sql](../supabase/migrations/0006_security_rls_and_storage_hardening.sql)  
   - Revokes `EXECUTE` on `public.match_knowledge_chunks` from `PUBLIC`, `anon`, and `authenticated` (granting only `service_role`), forces `knowledge-documents` Storage bucket to `public = FALSE`, and creates composite indexes (`idx_messages_conversation_created_at`, `idx_conversations_updated_at_desc`, `idx_knowledge_items_cat_status_pub`, `idx_admin_sessions_active_expiry`).
7. *(Optional initial seed)* [supabase/seed.sql](../supabase/seed.sql)  
   - Inserts baseline system settings and profile records (`knowledge_items` identity & portfolio seeds are also auto-seeded by `identity-seed.service.ts` on backend startup when absent).

---

## 2. Backup & Disaster Recovery Strategy

- **Supabase Managed Backups:** Enable Point-in-Time Recovery (PITR) / daily snapshots in Supabase Project Settings.
- **On-Demand Portable JSON Backup:** Sign in to Admin Dashboard (`Security Settings -> System Monitoring & Sanitized Backup`) and click **Export JSON Backup** (calls `GET /api/admin/backup/export`). This exports all `knowledge_items`, document metadata, `runtime_config`, and conversation summaries while strictly stripping passwords, session tokens, and API secrets.
- **Vector Re-Indexing:** Because `document-pipeline.service.ts` stores raw/cleaned text and original files inside the private `knowledge-documents` bucket, any item edit or **Reprocess** call regenerates `768d` embeddings cleanly without re-uploading files.
