import crypto from 'node:crypto';
import { buildJDAISystemPrompt, type AIMessage } from '@jd-ai/ai-core';
import type {
  ChatMessage,
  ChatResponse,
  KnowledgeCategory,
  PersonalityMode,
  QuestionIntent,
  RagDiagnostics,
  SourceAttribution,
  SupportedLanguage,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { runLLMInference } from './ai.service.js';
import { getConversationStore } from './conversation-store.js';
import { createEmbeddingService } from './document-pipeline.service.js';
import { getKnowledgeStore } from './knowledge-store.js';

const THANGLISH_MARKERS = [
  'enna',
  'epdi',
  'eppadi',
  'pannirukaaru',
  'pannirukaru',
  'pannaru',
  'pannanga',
  'sollu',
  'sollunga',
  'iruku',
  'irukku',
  'iruka',
  'panna',
  'pathu',
  'pathi',
  'machi',
  'nanba',
  'yaaru',
  'yaru',
  'ethana',
  'evlo',
  'kedaikum',
  'mudiyuma',
  'theriyuma',
  'venum',
];

const HINDI_ROMAN_MARKERS = ['kya', 'kaise', 'kaun', 'bhai', 'hai', 'hain', 'mera', 'unki'];

export function detectQuestionLanguage(
  text: string,
  requested: SupportedLanguage = 'auto'
): Exclude<SupportedLanguage, 'auto'> {
  if (requested !== 'auto') return requested;

  // Tamil Unicode block: U+0B80 - U+0BFF
  if (/[\u0B80-\u0BFF]/.test(text)) return 'ta';
  // Devanagari Unicode block: U+0900 - U+097F
  if (/[\u0900-\u097F]/.test(text)) return 'hi';

  const words = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (words.some((w) => THANGLISH_MARKERS.includes(w))) {
    return 'thanglish';
  }
  if (words.filter((w) => HINDI_ROMAN_MARKERS.includes(w)).length >= 2) {
    return 'hi';
  }

  return 'en';
}

export function classifyQuestionIntent(
  text: string,
  history: ChatMessage[]
): {
  intent: QuestionIntent;
  targetCategories: KnowledgeCategory[];
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
} {
  const lower = text.toLowerCase().trim();

  if (
    /^(hi|hello|hey|vanakkam|namaste|good morning|good evening|hii+)\b[!.\s]*$/i.test(
      lower
    )
  ) {
    return {
      intent: 'general_greeting',
      targetCategories: [],
      effectiveMode: 'personal',
    };
  }

  if (/\b(cgpa|gpa|grade|marks|percentage|academic|college|university|degree|education)\b/.test(lower)) {
    return {
      intent: 'academic_cgpa',
      targetCategories: ['academic_background', 'achievements'],
      effectiveMode: 'professional',
    };
  }

  if (/\b(intern|internship|work|worked|experience|company|job|freelance|professional|recruiter|hire)\b/.test(lower)) {
    return {
      intent: 'experience_internships',
      targetCategories: [
        'internships',
        'professional_experience',
        'personal_introduction',
        'projects',
        'technical_skills',
      ],
      effectiveMode: 'professional',
    };
  }

  if (/\b(project|projects|built|developed|app|website|campus lost|lost and found|jd-ai|portfolio)\b/.test(lower)) {
    return {
      intent: 'projects',
      targetCategories: ['projects', 'frameworks_and_libraries', 'technical_skills'],
      effectiveMode: 'professional',
    };
  }

  if (/\b(tech|technologies|skill|skills|stack|programming|language|languages|framework|frameworks|react|node|python|typescript|supabase)\b/.test(lower)) {
    return {
      intent: 'technical_skills',
      targetCategories: [
        'technical_skills',
        'programming_languages',
        'frameworks_and_libraries',
        'projects',
      ],
      effectiveMode: 'professional',
    };
  }

  if (/\b(goal|goals|career|future|aspiration|aim|plan)\b/.test(lower)) {
    return {
      intent: 'career_goals',
      targetCategories: ['career_goals', 'personal_introduction'],
      effectiveMode: 'professional',
    };
  }

  if (/\b(cert|certificate|certification|certifications|achievement|achievements|award|awards|hackathon)\b/.test(lower)) {
    return {
      intent: 'achievements_certs',
      targetCategories: ['certifications', 'achievements'],
      effectiveMode: 'professional',
    };
  }

  if (/\b(hobby|hobbies|interest|interests|free time|like|likes|music|sport|movie)\b/.test(lower)) {
    return {
      intent: 'hobbies_interests',
      targetCategories: ['hobbies_and_interests', 'personal_introduction'],
      effectiveMode: 'personal',
    };
  }

  if (/\b(contact|email|github|linkedin|social|reach|connect|link|links)\b/.test(lower)) {
    return {
      intent: 'contact_links',
      targetCategories: ['portfolio_and_social_links', 'personal_introduction'],
      effectiveMode: 'professional',
    };
  }

  if (/\b(who is|about dhinesh|introduce|tell me about him|who are you)\b/.test(lower)) {
    return {
      intent: 'identity_intro',
      targetCategories: [
        'personal_introduction',
        'academic_background',
        'projects',
        'technical_skills',
      ],
      effectiveMode: 'professional',
    };
  }

  if (
    history.length > 0 &&
    /\b(more|that|it|those|these|stack|details|explain further|elaborate|tell me more)\b/.test(
      lower
    )
  ) {
    return {
      intent: 'follow_up',
      targetCategories: [],
      effectiveMode: 'professional',
    };
  }

  return {
    intent: 'general_query',
    targetCategories: [],
    effectiveMode: 'professional',
  };
}

function buildContextualRetrievalQuery(
  question: string,
  intent: QuestionIntent,
  history: ChatMessage[]
): string {
  if (intent !== 'follow_up' && question.trim().split(/\s+/).length >= 4) {
    return question;
  }

  const lastUserTurn = [...history]
    .reverse()
    .find((m) => m.role === 'user')?.content;

  return lastUserTurn ? `${lastUserTurn} ${question}` : question;
}

function computeKeywordOverlap(
  query: string,
  text: string,
  includeSubjectName = false
): number {
  const stopWords = new Set([
    'who',
    'what',
    'when',
    'where',
    'which',
    'how',
    'why',
    'is',
    'are',
    'was',
    'were',
    'does',
    'did',
    'do',
    'has',
    'have',
    'can',
    'you',
    'tell',
    'me',
    'about',
    'his',
    'her',
    'the',
    'and',
    'for',
    'with',
    'into',
    'this',
    'that',
    'its',
    'more',
    ...(includeSubjectName ? [] : ['dhinesh', 'jayavel']),
  ]);
  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0B80-\u0BFF\u0900-\u097F]+/)
    .filter((t) => t.length >= 2 && !stopWords.has(t));

  if (tokens.length === 0) return 0;
  const hay = text.toLowerCase();
  let hits = 0;
  for (const tok of tokens) {
    if (hay.includes(tok)) hits += 1;
  }
  return hits / tokens.length;
}

function detectConflicts(
  intent: QuestionIntent,
  chunks: Array<{ title: string; content: string }>
): { conflictDetected: boolean; conflictSummary?: string } {
  if (intent !== 'academic_cgpa' || chunks.length < 2) {
    return { conflictDetected: false };
  }

  const foundValues = new Set<string>();
  const cgpaRegex =
    /(?:(?:cgpa|gpa)\s*(?:is|as|of|:|=|-|\s)*(\d+(?:\.\d+)?)|(\d+(?:\.\d+)?)\s*(?:cgpa|gpa))/gi;

  for (const chunk of chunks) {
    let match: RegExpExecArray | null;
    while ((match = cgpaRegex.exec(chunk.content)) !== null) {
      const val = match[1] ?? match[2];
      if (val) foundValues.add(val);
    }
  }

  if (foundValues.size > 1) {
    const vals = Array.from(foundValues).join(' vs ');
    return {
      conflictDetected: true,
      conflictSummary: `Conflicting CGPA/GPA values found across verified records (${vals}). Do not guess—report the conflicting values and ask the administrator to reconcile them.`,
    };
  }

  return { conflictDetected: false };
}

export async function prepareRagContext(params: {
  message: string;
  mode: PersonalityMode;
  language: SupportedLanguage;
  history: ChatMessage[];
}) {
  // Step 2: Language Detection
  const detectedLanguage = detectQuestionLanguage(params.message, params.language);

  // Step 3: Intent Classification
  const classification = classifyQuestionIntent(params.message, params.history);
  const effectiveMode =
    params.mode === 'auto' ? classification.effectiveMode : params.mode;

  // Step 4: Contextualize Follow-up & Generate Query Embedding
  const retrievalQuery = buildContextualRetrievalQuery(
    params.message,
    classification.intent,
    params.history
  );

  const blockedSummary = {
    unverifiedBlocked: 0,
    outdatedBlocked: 0,
    missingBlocked: 0,
    privateBlocked: 0,
  };

  if (classification.intent === 'general_greeting') {
    const diagnostics: RagDiagnostics = {
      detectedLanguage,
      intent: classification.intent,
      targetCategories: [],
      retrievedCount: 0,
      blockedSummary,
      conflictDetected: false,
      groundingStatus: 'greeting',
      sources: [],
    };

    const systemPrompt = buildJDAISystemPrompt({
      mode: effectiveMode,
      language: params.language,
      detectedLanguage,
      intent: classification.intent,
      groundingStatus: 'greeting',
      contextChunks: [],
    });

    return {
      detectedLanguage,
      effectiveMode,
      intent: classification.intent,
      diagnostics,
      systemPrompt,
    };
  }

  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();
  const queryEmbedding = await embeddingService.embedText(retrievalQuery);

  // Step 5: Semantic Search across stored vectors
  const candidates = await store.vectorSearch({
    queryEmbedding: queryEmbedding.vector,
    limit: 60,
  });

  // Step 6 & 7: Strict Verification & Privacy Filter + Relevance Thresholding
  const scored: Array<{
    chunk: (typeof candidates)[number]['chunk'];
    relevance: number;
  }> = [];

  for (const row of candidates) {
    const c = row.chunk;
    const isVerified = c.verificationStatus === 'verified';
    const isPubliclyAccessible = c.isPublic || c.allowPublicOverride;

    const kwScore = computeKeywordOverlap(
      retrievalQuery,
      `${c.title} ${c.content}`,
      classification.intent === 'identity_intro'
    );
    const categoryBoost = classification.targetCategories.includes(c.category)
      ? 0.12
      : 0;
    const relevance = Number(
      Math.min(1, row.similarity * 0.55 + kwScore * 0.45 + categoryBoost).toFixed(4)
    );

    // Track blocked sensitive/unverified matches that actually had lexical or semantic relevance
    const seemsRelevant =
      kwScore >= 0.25 || row.similarity >= Math.max(0.32, env.RAG_SIMILARITY_THRESHOLD);

    if (!c.ragEnabled) continue;

    if (!isPubliclyAccessible) {
      if (seemsRelevant) blockedSummary.privateBlocked += 1;
      continue;
    }

    if (!isVerified && !c.allowPublicOverride) {
      if (seemsRelevant) {
        if (c.verificationStatus === 'unverified') blockedSummary.unverifiedBlocked += 1;
        else if (c.verificationStatus === 'outdated') blockedSummary.outdatedBlocked += 1;
        else if (c.verificationStatus === 'missing') blockedSummary.missingBlocked += 1;
      }
      continue;
    }

    // Never pad context with unrelated documents
    const passesThreshold =
      kwScore >= 0.2 || row.similarity >= Math.max(0.32, env.RAG_SIMILARITY_THRESHOLD);

    if (!passesThreshold || relevance < env.RAG_SIMILARITY_THRESHOLD) {
      continue;
    }

    scored.push({ chunk: c, relevance });
  }

  scored.sort((a, b) => b.relevance - a.relevance);
  const selected = scored.slice(0, env.RAG_TOP_K);

  // Step 8: Conflict Detection & Context Construction
  const conflict = detectConflicts(
    classification.intent,
    selected.map((s) => ({ title: s.chunk.title, content: s.chunk.content }))
  );

  const groundingStatus: RagDiagnostics['groundingStatus'] =
    selected.length === 0
      ? 'unavailable'
      : conflict.conflictDetected
        ? 'conflict_detected'
        : 'grounded';

  const sources: SourceAttribution[] = selected.map((s, idx) => ({
    id: `S${idx + 1}`,
    title: s.chunk.title,
    sourceType: s.chunk.sourceType,
    category: s.chunk.category,
    excerpt: s.chunk.content.slice(0, 220),
    relevance: s.relevance,
    verificationStatus: s.chunk.verificationStatus,
    knowledgeItemId: s.chunk.knowledgeItemId,
    documentId: s.chunk.documentId,
    disclaimer:
      'Retrieval relevance indicates semantic/keyword match score, not an automatic guarantee of factual correctness.',
  }));

  const diagnostics: RagDiagnostics = {
    detectedLanguage,
    intent: classification.intent,
    targetCategories: classification.targetCategories,
    retrievedCount: selected.length,
    blockedSummary,
    conflictDetected: conflict.conflictDetected,
    conflictSummary: conflict.conflictSummary,
    groundingStatus,
    sources,
  };

  const systemPrompt = buildJDAISystemPrompt({
    mode: effectiveMode,
    language: params.language,
    detectedLanguage,
    intent: classification.intent,
    groundingStatus,
    conflictSummary: conflict.conflictSummary,
    contextChunks: selected.map((s, idx) => ({
      sourceLabel: `S${idx + 1}`,
      title: s.chunk.title,
      sourceType: s.chunk.sourceType,
      category: s.chunk.category,
      content: s.chunk.content,
      relevance: s.relevance,
    })),
  });

  return {
    detectedLanguage,
    effectiveMode,
    intent: classification.intent,
    diagnostics,
    systemPrompt,
  };
}

export async function executeRagChat(params: {
  message: string;
  conversationId?: string;
  mode: PersonalityMode;
  language: SupportedLanguage;
}): Promise<ChatResponse> {
  const convStore = getConversationStore();

  // Load prior conversation turns for contextual answers & follow-up resolution
  const existingDetail = params.conversationId
    ? await convStore.getConversation(params.conversationId)
    : null;
  const history = existingDetail?.messages.slice(-8) ?? [];

  const rag = await prepareRagContext({
    message: params.message,
    mode: params.mode,
    language: params.language,
    history,
  });

  const llmMessages: AIMessage[] = [
    { role: 'system', content: rag.systemPrompt },
    ...history
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    { role: 'user', content: params.message },
  ];

  // Step 9 & 10: Call LLM Provider (attaches ragDiagnostics honestly if unconfigured)
  const inference = await runLLMInference({
    messages: llmMessages,
    mode: rag.effectiveMode,
    language: rag.detectedLanguage,
    diagnosticContext: {
      ragDiagnostics: rag.diagnostics,
      detectedLanguage: rag.detectedLanguage,
      effectiveMode: rag.effectiveMode,
      intent: rag.intent,
    },
  });

  // Step 12: Persist conversation & messages
  const conversation = await convStore.ensureConversation({
    conversationId: params.conversationId,
    title:
      params.message.length > 42
        ? `${params.message.slice(0, 42)}...`
        : params.message,
    mode: params.mode,
    language: params.language,
  });

  const nowUser = new Date().toISOString();
  await convStore.appendMessage({
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    role: 'user',
    content: params.message,
    detectedLanguage: rag.detectedLanguage,
    effectiveMode: rag.effectiveMode,
    intent: rag.intent,
    createdAt: nowUser,
  });

  const assistantMsg: ChatMessage = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    role: 'assistant',
    content: inference.content,
    detectedLanguage: rag.detectedLanguage,
    effectiveMode: rag.effectiveMode,
    intent: rag.intent,
    sources: rag.diagnostics.sources,
    ragDiagnostics: rag.diagnostics,
    usage: inference.usage,
    model: inference.model,
    provider: inference.provider,
    createdAt: new Date().toISOString(),
  };

  await convStore.appendMessage(assistantMsg);

  // Step 11: Return grounded response with source attribution
  return {
    conversationId: conversation.id,
    message: assistantMsg,
    detectedLanguage: rag.detectedLanguage,
    effectiveMode: rag.effectiveMode,
    intent: rag.intent,
    sources: rag.diagnostics.sources,
    ragDiagnostics: rag.diagnostics,
    usage: inference.usage,
  };
}
