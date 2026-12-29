-- ============================================================================
-- JD-AI — Phase 9 Security RLS, Private Storage & Performance Index Hardening
-- ============================================================================

-- 1. Restrict pgvector match RPC so anon/authenticated cannot pass include_private=TRUE directly
REVOKE ALL ON FUNCTION public.match_knowledge_chunks(vector, float, int, boolean, boolean, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.match_knowledge_chunks(vector, float, int, boolean, boolean, text)
  TO service_role;

-- 2. Harden Supabase Storage bucket (private by default, service_role access only)
INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge-documents', 'knowledge-documents', FALSE)
ON CONFLICT (id) DO UPDATE SET public = FALSE;

DROP POLICY IF EXISTS "Service role full access to knowledge documents bucket" ON storage.objects;
CREATE POLICY "Service role full access to knowledge documents bucket"
  ON storage.objects FOR ALL
  USING (bucket_id = 'knowledge-documents' AND auth.role() = 'service_role')
  WITH CHECK (bucket_id = 'knowledge-documents' AND auth.role() = 'service_role');

-- 3. Composite performance indexes for pagination, conversation isolation, and RAG filtering
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created_at
  ON public.messages(conversation_id, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_conversations_updated_at_desc
  ON public.conversations(updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_knowledge_items_cat_status_pub
  ON public.knowledge_items(category, verification_status, is_public)
  WHERE rag_enabled = TRUE;

CREATE INDEX IF NOT EXISTS idx_admin_sessions_active_expiry
  ON public.admin_sessions(admin_id, expires_at)
  WHERE revoked_at IS NULL;
