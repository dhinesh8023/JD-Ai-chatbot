# JD-AI Supabase Database Setup

## Migrations

1. `migrations/0001_initial_foundation.sql`:
   - `user_profiles`, `user_preferences`, `user_sessions`, `conversations`, `messages`, `chat_history_summaries`
2. `migrations/0002_knowledge_documents_and_system_settings.sql`:
   - `knowledge_documents`, `system_settings` + public/admin RLS policies
3. `migrations/0003_personal_knowledge_and_pgvector.sql`:
   - Enables `vector` (`pgvector`) extension, `knowledge_items` (13 categories), `knowledge_chunks` (`vector(768)` + HNSW), `match_knowledge_chunks(...)` RPC
4. `migrations/0004_conversation_memory_and_feedback.sql`:
   - Adds conversation `active_topic`, `memory_enabled`, `visitor_session_id`, message `feedback` / `follow_up_suggestions` / `regenerated_from_id`, and isolated `visitor_memory_profiles`
5. `seed.sql`:
   - Baseline verified knowledge items for Dhinesh Jayavel

## Applying Migrations

Run `0001`, `0002`, `0003`, `0004`, and optionally `seed.sql` in order inside Supabase **SQL Editor**, or via `supabase db push`.
