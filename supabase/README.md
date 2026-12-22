# JD-AI Supabase Database Setup

## Migrations

- `migrations/0001_initial_foundation.sql` establishes the Phase 1 relational foundation:
  - `user_profiles`
  - `user_preferences`
  - `user_sessions`
  - `conversations`
  - `messages`
  - `chat_history_summaries`
- Includes foreign keys, composite indexes, `updated_at` triggers, and strict Row Level Security (`RLS`) policies.

## Applying Migrations

### Option A: Supabase Dashboard (SQL Editor)
1. Open your Supabase project → **SQL Editor**.
2. Paste the contents of `migrations/0001_initial_foundation.sql`.
3. Run the query and verify all 6 tables appear under **Table Editor** with RLS enabled.

### Option B: Supabase CLI
```bash
supabase link --project-ref <your-project-ref>
supabase db push
```
