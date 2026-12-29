-- ============================================================================
-- JD-AI — Phase 4 Conversation Intelligence & Memory Migration
-- Adds topic tracking, conversation memory opt-in, message feedback,
-- follow-up suggestions, and isolated visitor_memory_profiles.
-- ============================================================================

ALTER TABLE public.conversations
  ADD COLUMN IF NOT EXISTS active_topic TEXT,
  ADD COLUMN IF NOT EXISTS memory_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS visitor_session_id TEXT;

CREATE INDEX IF NOT EXISTS idx_conversations_visitor_session
  ON public.conversations(visitor_session_id, updated_at DESC);

ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS feedback TEXT CHECK (feedback IN ('up', 'down')),
  ADD COLUMN IF NOT EXISTS follow_up_suggestions JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS regenerated_from_id UUID REFERENCES public.messages(id) ON DELETE SET NULL;

-- ----------------------------------------------------------------------------
-- Visitor Long-Term Memory & Preferences (Strictly isolated from Dhinesh's KB)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.visitor_memory_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id TEXT NOT NULL UNIQUE,
  preferred_mode TEXT NOT NULL DEFAULT 'auto'
    CHECK (preferred_mode IN ('auto', 'personal', 'professional')),
  preferred_language TEXT NOT NULL DEFAULT 'auto'
    CHECK (preferred_language IN ('auto', 'en', 'ta', 'thanglish', 'hi')),
  allow_long_term_memory BOOLEAN NOT NULL DEFAULT FALSE,
  remembered_topics JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_visitor_memory_session_id
  ON public.visitor_memory_profiles(session_id);

CREATE TRIGGER trg_visitor_memory_profiles_updated_at
  BEFORE UPDATE ON public.visitor_memory_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.visitor_memory_profiles ENABLE ROW LEVEL SECURITY;

-- Managed exclusively through backend service_role with session_id isolation
CREATE POLICY "Admins can view visitor memory profiles"
  ON public.visitor_memory_profiles FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin')
    )
  );
