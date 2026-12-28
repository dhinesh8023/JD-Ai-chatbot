-- ============================================================================
-- JD-AI — Phase 1 Database Foundation Extension
-- Tables: knowledge_documents, system_settings
-- Preserves 0001_initial_foundation.sql and adds document & settings schema.
-- ============================================================================

-- ----------------------------------------------------------------------------
-- 1. Knowledge Documents (metadata & indexing lifecycle for RAG pipeline)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.knowledge_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('pdf', 'docx', 'txt', 'md', 'manual')),
  storage_path TEXT NOT NULL,
  file_size_bytes BIGINT NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  source_category TEXT NOT NULL DEFAULT 'general'
    CHECK (source_category IN ('resume', 'project', 'certificate', 'biography', 'general')),
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'processing', 'indexed', 'failed')),
  chunk_count INTEGER NOT NULL DEFAULT 0 CHECK (chunk_count >= 0),
  error_message TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  rag_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  uploaded_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  indexed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_knowledge_documents_status
  ON public.knowledge_documents(status);

CREATE INDEX IF NOT EXISTS idx_knowledge_documents_rag_active
  ON public.knowledge_documents(rag_enabled, status)
  WHERE rag_enabled = TRUE AND status = 'indexed';

CREATE TRIGGER trg_knowledge_documents_updated_at
  BEFORE UPDATE ON public.knowledge_documents
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. System Settings (centralized platform, AI, voice & UI configuration)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  key TEXT NOT NULL UNIQUE,
  value JSONB NOT NULL DEFAULT '{}'::jsonb,
  description TEXT,
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  updated_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_system_settings_key
  ON public.system_settings(key);

CREATE TRIGGER trg_system_settings_updated_at
  BEFORE UPDATE ON public.system_settings
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Seed default non-sensitive system configuration
INSERT INTO public.system_settings (key, value, description, is_public)
VALUES
  (
    'brand_identity',
    '{"name":"JD-AI","owner":"Dhinesh Jayavel","welcomeTitle":"Hey! I''m JD-AI, the digital twin of Dhinesh Jayavel.","welcomeSubtitle":"Ask me anything about my skills, projects, education, experience, or interests."}'::jsonb,
    'Public JD-AI branding and welcome screen copy',
    TRUE
  ),
  (
    'chatbot_defaults',
    '{"defaultMode":"auto","defaultLanguage":"auto","supportedLanguages":["en","ta","thanglish","hi"],"personalityModes":["auto","personal","professional"]}'::jsonb,
    'Default chatbot personality and language settings',
    TRUE
  ),
  (
    'rag_policy',
    '{"similarityThreshold":0.72,"maxContextChunks":6,"strictGrounding":true}'::jsonb,
    'Internal RAG retrieval and anti-hallucination settings',
    FALSE
  )
ON CONFLICT (key) DO NOTHING;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.knowledge_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_settings ENABLE ROW LEVEL SECURITY;

-- Private knowledge documents are accessible only via backend service_role
-- (or the owner/admin profile when authenticated).
CREATE POLICY "Owners and admins can manage knowledge documents"
  ON public.knowledge_documents FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin')
    )
  );

-- Public clients may read only explicitly public system settings
CREATE POLICY "Public can read public system settings"
  ON public.system_settings FOR SELECT
  USING (is_public = TRUE);

CREATE POLICY "Owners and admins can manage all system settings"
  ON public.system_settings FOR ALL
  USING (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin')
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.user_profiles p
      WHERE p.id = auth.uid()
        AND p.role IN ('owner', 'admin')
    )
  );
