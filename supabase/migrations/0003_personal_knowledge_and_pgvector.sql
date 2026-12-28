-- ============================================================================
-- JD-AI — Phase 2 Personal Knowledge Management & pgvector Migration
-- Enables pgvector, adds knowledge_items, enhances knowledge_documents,
-- creates knowledge_chunks (vector(768)) + HNSW index + match_knowledge_chunks RPC
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;

-- ----------------------------------------------------------------------------
-- 1. Structured Personal Knowledge Items (13 Categories + Verification States)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.knowledge_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK (
    category IN (
      'personal_introduction',
      'academic_background',
      'technical_skills',
      'programming_languages',
      'frameworks_and_libraries',
      'projects',
      'internships',
      'certifications',
      'achievements',
      'career_goals',
      'hobbies_and_interests',
      'professional_experience',
      'portfolio_and_social_links'
    )
  ),
  content TEXT NOT NULL,
  summary TEXT,
  tags TEXT[] NOT NULL DEFAULT '{}',
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('verified', 'unverified', 'outdated', 'missing')),
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  allow_public_override BOOLEAN NOT NULL DEFAULT FALSE,
  rag_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  source_url TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  verified_at TIMESTAMPTZ,
  verified_by UUID REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_knowledge_items_category
  ON public.knowledge_items(category);

CREATE INDEX IF NOT EXISTS idx_knowledge_items_verification_public
  ON public.knowledge_items(verification_status, is_public, updated_at DESC);

CREATE TRIGGER trg_knowledge_items_updated_at
  BEFORE UPDATE ON public.knowledge_items
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 2. Extend knowledge_documents with 13-category alignment & verification
-- ----------------------------------------------------------------------------
ALTER TABLE public.knowledge_documents
  ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'personal_introduction',
  ADD COLUMN IF NOT EXISTS verification_status TEXT NOT NULL DEFAULT 'unverified',
  ADD COLUMN IF NOT EXISTS allow_public_override BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS extracted_text TEXT,
  ADD COLUMN IF NOT EXISTS cleaned_text TEXT,
  ADD COLUMN IF NOT EXISTS pipeline_steps JSONB NOT NULL DEFAULT '[]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_knowledge_documents_verification_status'
  ) THEN
    ALTER TABLE public.knowledge_documents
      ADD CONSTRAINT chk_knowledge_documents_verification_status
      CHECK (verification_status IN ('verified', 'unverified', 'outdated', 'missing'));
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_knowledge_documents_source_category'
  ) THEN
    ALTER TABLE public.knowledge_documents
      ADD CONSTRAINT chk_knowledge_documents_source_category
      CHECK (
        source_category IN (
          'resume',
          'certificate',
          'project',
          'offer_letter',
          'academic',
          'personal_profile',
          'biography',
          'general'
        )
      );
  END IF;
END $$;

-- ----------------------------------------------------------------------------
-- 3. Vector Knowledge Chunks (Linked to Source Item or Source Document)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  source_type TEXT NOT NULL CHECK (source_type IN ('knowledge_item', 'document')),
  knowledge_item_id UUID REFERENCES public.knowledge_items(id) ON DELETE CASCADE,
  document_id UUID REFERENCES public.knowledge_documents(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL CHECK (chunk_index >= 0),
  title TEXT NOT NULL,
  category TEXT NOT NULL,
  content TEXT NOT NULL,
  token_estimate INTEGER NOT NULL DEFAULT 0,
  verification_status TEXT NOT NULL DEFAULT 'unverified'
    CHECK (verification_status IN ('verified', 'unverified', 'outdated', 'missing')),
  is_public BOOLEAN NOT NULL DEFAULT FALSE,
  allow_public_override BOOLEAN NOT NULL DEFAULT FALSE,
  rag_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  embedding vector(768) NOT NULL,
  embedding_provider TEXT NOT NULL DEFAULT 'gemini',
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT chk_knowledge_chunks_source_ref CHECK (
    (source_type = 'knowledge_item' AND knowledge_item_id IS NOT NULL AND document_id IS NULL)
    OR
    (source_type = 'document' AND document_id IS NOT NULL AND knowledge_item_id IS NULL)
  )
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_item_id
  ON public.knowledge_chunks(knowledge_item_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_document_id
  ON public.knowledge_chunks(document_id);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_filter
  ON public.knowledge_chunks(verification_status, is_public, rag_enabled, category);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding_hnsw
  ON public.knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TRIGGER trg_knowledge_chunks_updated_at
  BEFORE UPDATE ON public.knowledge_chunks
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- ----------------------------------------------------------------------------
-- 4. Semantic Search RPC with Strict Verification & Privacy Guardrails
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.match_knowledge_chunks(
  query_embedding vector(768),
  match_threshold FLOAT DEFAULT 0.35,
  match_count INT DEFAULT 6,
  include_private BOOLEAN DEFAULT FALSE,
  include_unverified BOOLEAN DEFAULT FALSE,
  filter_category TEXT DEFAULT NULL
)
RETURNS TABLE (
  id UUID,
  source_type TEXT,
  knowledge_item_id UUID,
  document_id UUID,
  chunk_index INT,
  title TEXT,
  category TEXT,
  content TEXT,
  verification_status TEXT,
  is_public BOOLEAN,
  allow_public_override BOOLEAN,
  embedding_provider TEXT,
  metadata JSONB,
  similarity FLOAT
)
LANGUAGE sql
STABLE
AS $$
  SELECT
    kc.id,
    kc.source_type,
    kc.knowledge_item_id,
    kc.document_id,
    kc.chunk_index,
    kc.title,
    kc.category,
    kc.content,
    kc.verification_status,
    kc.is_public,
    kc.allow_public_override,
    kc.embedding_provider,
    kc.metadata,
    1 - (kc.embedding <=> query_embedding) AS similarity
  FROM public.knowledge_chunks kc
  LEFT JOIN public.knowledge_documents kd ON kc.document_id = kd.id
  WHERE
    kc.rag_enabled = TRUE
    AND (kc.source_type <> 'document' OR kd.status = 'indexed')
    AND (filter_category IS NULL OR kc.category = filter_category)
    AND (
      include_private = TRUE
      OR kc.is_public = TRUE
      OR kc.allow_public_override = TRUE
    )
    AND (
      include_unverified = TRUE
      OR kc.verification_status = 'verified'
      OR kc.allow_public_override = TRUE
    )
    AND (1 - (kc.embedding <=> query_embedding)) >= match_threshold
  ORDER BY kc.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================

ALTER TABLE public.knowledge_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- Public can only read explicitly public + verified items
CREATE POLICY "Public can read verified public knowledge items"
  ON public.knowledge_items FOR SELECT
  USING (
    (is_public = TRUE AND verification_status = 'verified')
    OR allow_public_override = TRUE
  );

CREATE POLICY "Owners and admins can manage all knowledge items"
  ON public.knowledge_items FOR ALL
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

CREATE POLICY "Owners and admins can manage all knowledge chunks"
  ON public.knowledge_chunks FOR ALL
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
