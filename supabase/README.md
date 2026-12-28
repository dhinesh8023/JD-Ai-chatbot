# JD-AI Supabase Database Setup

## Migrations

1. `migrations/0001_initial_foundation.sql`:
   - `user_profiles`, `user_preferences`, `user_sessions`, `conversations`, `messages`, `chat_history_summaries`
2. `migrations/0002_knowledge_documents_and_system_settings.sql`:
   - `knowledge_documents` (file metadata & RAG indexing status lifecycle)
   - `system_settings` (centralized platform, branding & chatbot defaults with public/private RLS split)

All tables enforce foreign keys, indexes, `updated_at` triggers, and Row Level Security (`RLS`).

## Applying Migrations

### Option A: Supabase Dashboard (SQL Editor)
1. Open your Supabase project → **SQL Editor**.
2. Run `migrations/0001_initial_foundation.sql`.
3. Run `migrations/0002_knowledge_documents_and_system_settings.sql`.
4. Verify all 8 tables appear under **Table Editor** with RLS enabled.

### Option B: Supabase CLI
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```
