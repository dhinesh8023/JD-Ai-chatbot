-- ============================================================================
-- JD-AI — Phase 2 Seed Template (Verified Personal Knowledge Baseline)
-- Run after 0001, 0002, and 0003 migrations.
-- Note: Knowledge embeddings are populated when items are saved or re-indexed
-- via POST /api/knowledge/items or the Admin Knowledge UI.
-- ============================================================================

INSERT INTO public.knowledge_items (
  title,
  category,
  content,
  summary,
  tags,
  verification_status,
  is_public,
  rag_enabled,
  verified_at
)
VALUES
  (
    'Personal Introduction — Dhinesh Jayavel',
    'personal_introduction',
    'Dhinesh Jayavel is a software developer and AI builder focused on full-stack web engineering, applied machine learning, and intelligent digital systems.',
    'Core introduction of Dhinesh Jayavel',
    ARRAY['Dhinesh Jayavel', 'AI', 'Full-Stack'],
    'verified',
    TRUE,
    TRUE,
    timezone('utc', now())
  ),
  (
    'Campus Lost and Found 2.0',
    'projects',
    'Campus Lost and Found 2.0 is a full-stack web application designed to help students report, search, and recover lost items across campus efficiently.',
    'Campus Lost and Found platform',
    ARRAY['React', 'Node.js', 'Full-Stack'],
    'verified',
    TRUE,
    TRUE,
    timezone('utc', now())
  )
ON CONFLICT DO NOTHING;
