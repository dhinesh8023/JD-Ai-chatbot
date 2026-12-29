export const KNOWLEDGE_CATEGORIES = [
  { id: 'personal_introduction', label: 'Personal Introduction' },
  { id: 'academic_background', label: 'Academic Background' },
  { id: 'technical_skills', label: 'Technical Skills' },
  { id: 'programming_languages', label: 'Programming Languages' },
  { id: 'frameworks_and_libraries', label: 'Frameworks & Libraries' },
  { id: 'projects', label: 'Projects' },
  { id: 'internships', label: 'Internships' },
  { id: 'certifications', label: 'Certifications' },
  { id: 'achievements', label: 'Achievements' },
  { id: 'career_goals', label: 'Career Goals' },
  { id: 'hobbies_and_interests', label: 'Hobbies & Interests' },
  { id: 'professional_experience', label: 'Professional Experience' },
  { id: 'portfolio_and_social_links', label: 'Portfolio & Social Links' },
] as const;

export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number]['id'];

export const DOCUMENT_SOURCE_CATEGORIES = [
  { id: 'resume', label: 'Resume / CV' },
  { id: 'certificate', label: 'Certificates' },
  { id: 'project', label: 'Project Documentation' },
  { id: 'offer_letter', label: 'Internship Offer Letters' },
  { id: 'academic', label: 'Academic Documents' },
  { id: 'personal_profile', label: 'Personal Profile Documents' },
  { id: 'general', label: 'General Supporting Docs' },
] as const;

export type DocumentSourceCategory = (typeof DOCUMENT_SOURCE_CATEGORIES)[number]['id'];

export type VerificationStatus = 'verified' | 'unverified' | 'outdated' | 'missing';

export type DocumentProcessingStatus = 'pending' | 'processing' | 'indexed' | 'failed';

export type SupportedDocumentFormat = 'pdf' | 'docx' | 'txt' | 'md' | 'json';

export interface PipelineStepTrace {
  step: string;
  status: 'completed' | 'failed' | 'skipped';
  detail: string;
  timestamp: string;
}

export interface ProjectKnowledgeProfile {
  overview?: string;
  problemStatement?: string;
  mainObjective?: string;
  realWorldUseCase?: string;
  technologiesUsed?: string[];
  architecture?: string;
  databaseDetails?: string;
  mainFeatures?: string[];
  individualContributions?: string;
  challengesAndSolutions?: string;
  githubUrl?: string;
  liveUrl?: string;
  screenshotsOrDemoUrl?: string;
  developmentStatus?: 'completed' | 'in_progress' | 'planned' | 'pending_details';
}

export interface KnowledgeItem {
  id: string;
  title: string;
  category: KnowledgeCategory;
  content: string;
  summary: string | null;
  tags: string[];
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride: boolean;
  ragEnabled: boolean;
  sourceUrl: string | null;
  projectDetails?: ProjectKnowledgeProfile | null;
  chunkCount: number;
  verifiedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeDocument {
  id: string;
  title: string;
  fileName: string;
  fileType: SupportedDocumentFormat;
  storagePath: string;
  fileSizeBytes: number;
  sourceCategory: DocumentSourceCategory;
  category: KnowledgeCategory;
  status: DocumentProcessingStatus;
  chunkCount: number;
  errorMessage: string | null;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride: boolean;
  ragEnabled: boolean;
  extractedPreview: string | null;
  pipelineSteps: PipelineStepTrace[];
  indexedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeChunkRecord {
  id: string;
  sourceType: 'knowledge_item' | 'document';
  knowledgeItemId: string | null;
  documentId: string | null;
  chunkIndex: number;
  title: string;
  category: KnowledgeCategory;
  content: string;
  tokenEstimate: number;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride: boolean;
  ragEnabled: boolean;
  embeddingProvider: string;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeSearchMatch {
  chunk: Omit<KnowledgeChunkRecord, 'metadata'> & { metadata: Record<string, unknown> };
  similarity: number;
  keywordScore: number;
  combinedScore: number;
  accessibilityReason: string;
}

export interface KnowledgeSearchResponse {
  query: string;
  scope: 'public' | 'admin';
  embeddingProvider: string;
  storageBackend: 'supabase-pgvector' | 'local-fallback';
  totalMatches: number;
  blockedSummary: {
    unverifiedBlocked: number;
    outdatedBlocked: number;
    missingBlocked: number;
    privateBlocked: number;
  };
  matches: KnowledgeSearchMatch[];
}

export interface KnowledgeOverviewStats {
  storageBackend: 'supabase-pgvector' | 'local-fallback';
  embeddingProvider: string;
  embeddingDimensions: number;
  totalItems: number;
  verifiedItems: number;
  unverifiedItems: number;
  outdatedItems: number;
  missingItems: number;
  privateItems: number;
  totalDocuments: number;
  indexedDocuments: number;
  failedDocuments: number;
  totalChunks: number;
}
