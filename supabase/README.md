# JD-AI Supabase Database Setup

## Migrations

1. `migrations/0001_initial_foundation.sql`:
   - `user_profiles`, `user_preferences`, `user_sessions`, `conversations`, `messages`, `chat_history_summaries`
2. `migrations/0002_knowledge_documents_and_system_settings.sql`:
   - `knowledge_documents`, `system_settings` + public/admin RLS policies
3. `migrations/0003_personal_knowledge_and_pgvector.sql`:
   - Enables `vector` (`pgvector`) extension
   - `knowledge_items` (13 personal categories + verification states + privacy controls)
   - Enhances `knowledge_documents` with extracted/cleaned text & 10-step pipeline trace
   - `knowledge_chunks` (`vector(768)` + HNSW cosine index + source references)
   - `match_knowledge_chunks(...)` RPC enforcing verified + public retrieval boundaries
4. `seed.sql`:
   - Baseline verified knowledge items for Dhinesh Jayavel

## Applying Migrations

### Option A: Supabase Dashboard (SQL Editor)
Run `0001`, `0002`, `0003`, and optionally `seed.sql` in sequence inside Supabase **SQL Editor**.

### Option B: Supabase CLI
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```
