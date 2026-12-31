import crypto from 'node:crypto';
import {
  buildJDAISystemPrompt,
  detectMultilingualLanguage,
  detectPromptInjectionAndAbuse,
  expandMultilingualQuery,
  validateAIResponseContent,
  validateAndRedactAIOutput,
  type AIMessage,
} from '@jd-ai/ai-core';
import type {
  ChatMessage,
  ChatResponse,
  ChatStreamEvent,
  ConcreteLanguage,
  KnowledgeCategory,
  PersonalityMode,
  QuestionIntent,
  RagDiagnostics,
  SourceAttribution,
  SupportedLanguage,
  VisitorMemoryProfile,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import { runLLMInference, runLLMInferenceStream } from './ai.service.js';
import { getConversationStore } from './conversation-store.js';
import { createEmbeddingService } from './document-pipeline.service.js';
import { getKnowledgeStore } from './knowledge-store.js';
import { recordAISecurityEvent } from './monitoring.service.js';
import { getRuntimeConfigSync } from './runtime-config.service.js';

const KNOWN_TOPIC_PATTERNS: Array<{ pattern: RegExp; topic: string }> = [
  { pattern: /study[\s-]+material|6gje/i, topic: 'Study Material' },
  { pattern: /intern[\s_]*2|internship\s+mini|mini\s+builds|mini\s+projects/i, topic: 'Internship Mini Builds' },
  { pattern: /campus[\s-]+l[\s-]+t|campus\s+lost\s+and\s+found|lost\s+and\s+found/i, topic: 'Campus Lost and Found' },
  { pattern: /jayavel[\s-]+event|jayavel\s+wedding|event\s+decorators/i, topic: 'Jayavel Event Decorators' },
  { pattern: /drive[\s-]+(with[\s-]+)?legal/i, topic: 'Drive with Legal AI' },
  { pattern: /previous\s+portfolio|current\s+portfolio|dhinesh-profile-plum|dhinesh-jayavel-2/i, topic: 'Portfolio Versions' },
  { pattern: /jd-ai|personal\s+ai\s+twin/i, topic: 'JD-AI Personal AI Twin' },
  { pattern: /careerpilot/i, topic: 'CareerPilot AI' },
  { pattern: /vayalvetri/i, topic: 'VayalVetri AI' },
];

export function detectQuestionLanguage(
  text: string,
  requested: SupportedLanguage = 'auto',
  previousLanguage: ConcreteLanguage | null = null
): ConcreteLanguage {
  return detectMultilingualLanguage({
    text,
    requestedLanguage: requested,
    previousLanguage,
    extraLanguages: env.extraLanguages,
  }).detectedLanguage;
}

export function classifyQuestionIntent(
  text: string,
  history: ChatMessage[]
): {
  intent: QuestionIntent;
  targetCategories: KnowledgeCategory[];
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  explicitTopic: string | null;
} {
  const lower = text.toLowerCase().trim();
  const matchedTopic =
    KNOWN_TOPIC_PATTERNS.find((entry) => entry.pattern.test(text))?.topic ?? null;

  if (
    /^(hi|hello|hey|vanakkam|namaste|good morning|good evening|hii+)\b[!.\s]*$/i.test(
      lower
    )
  ) {
    return {
      intent: 'general_greeting',
      targetCategories: [],
      effectiveMode: 'personal',
      explicitTopic: null,
    };
  }

  if (/\b(cgpa|gpa|grade|marks|percentage|academic|college|university|degree|education)\b/.test(lower)) {
    return {
      intent: 'academic_cgpa',
      targetCategories: ['academic_background', 'achievements'],
      effectiveMode: 'professional',
      explicitTopic: matchedTopic ?? 'Academic Background & CGPA',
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
      explicitTopic: matchedTopic ?? 'Internships & Experience',
    };
  }

  if (
    /\b(project|projects|built|developed|study material|intern_2|mini builds|campus-l-t|campus lost|lost and found|jayavel event|decorators|drive with legal|drive legal|jd-ai)\b/.test(
      lower
    )
  ) {
    return {
      intent: 'projects',
      targetCategories: ['projects', 'frameworks_and_libraries', 'technical_skills'],
      effectiveMode: 'professional',
      explicitTopic: matchedTopic ?? 'Projects',
    };
  }

  if (/\b(contact|email|github|linkedin|instagram|social|reach|connect|link|links|portfolio|previous portfolio|current portfolio)\b/.test(lower)) {
    return {
      intent: 'contact_links',
      targetCategories: ['portfolio_and_social_links', 'personal_introduction', 'projects'],
      effectiveMode: 'professional',
      explicitTopic: matchedTopic ?? 'Portfolio & Social Links',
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
      explicitTopic: matchedTopic,
    };
  }

  if (/\b(goal|goals|career|future|aspiration|aim|plan)\b/.test(lower)) {
    return {
      intent: 'career_goals',
      targetCategories: ['career_goals', 'personal_introduction'],
      effectiveMode: 'professional',
      explicitTopic: 'Career Goals',
    };
  }

  if (/\b(cert|certificate|certification|certifications|achievement|achievements|award|awards|hackathon)\b/.test(lower)) {
    return {
      intent: 'achievements_certs',
      targetCategories: ['certifications', 'achievements'],
      effectiveMode: 'professional',
      explicitTopic: 'Certifications & Achievements',
    };
  }

  if (/\b(hobby|hobbies|interest|interests|free time|like|likes|music|sport|movie)\b/.test(lower)) {
    return {
      intent: 'hobbies_interests',
      targetCategories: ['hobbies_and_interests', 'personal_introduction'],
      effectiveMode: 'personal',
      explicitTopic: 'Hobbies & Interests',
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
      explicitTopic: 'Dhinesh Jayavel Overview',
    };
  }

  const hasAnaphora =
    /\b(that project|this project|that|this|it|its|more|details|explain more|tell me more|elaborate|technologies did he use|did he use)\b/i.test(
      lower
    );

  if (history.length > 0 && hasAnaphora) {
    return {
      intent: 'follow_up',
      targetCategories: [],
      effectiveMode: 'professional',
      explicitTopic: matchedTopic,
    };
  }

  return {
    intent: 'general_query',
    targetCategories: [],
    effectiveMode: 'professional',
    explicitTopic: matchedTopic,
  };
}

function resolveConversationalContext(params: {
  question: string;
  intent: QuestionIntent;
  explicitTopic: string | null;
  priorTopic: string | null;
  history: ChatMessage[];
}) {
  const lower = params.question.toLowerCase();
  const usesAnaphora =
    params.intent === 'follow_up' ||
    /\b(that project|this project|that|this|it|its|he|his|him|explain more|tell me more|elaborate)\b/i.test(
      lower
    );

  let inferredPreviousTopic = params.priorTopic;
  if (!inferredPreviousTopic) {
    for (let i = params.history.length - 1; i >= 0; i -= 1) {
      const m = params.history[i]!;
      const hit = KNOWN_TOPIC_PATTERNS.find((p) => p.pattern.test(m.content));
      if (hit) {
        inferredPreviousTopic = hit.topic;
        break;
      }
      if (m.sources && m.sources.length > 0) {
        inferredPreviousTopic = m.sources[0]!.title;
        break;
      }
    }
  }

  const topicShifted = Boolean(
    params.explicitTopic &&
      inferredPreviousTopic &&
      params.explicitTopic.toLowerCase() !== inferredPreviousTopic.toLowerCase()
  );

  // If the question asks about technologies/details using "he"/"that project"/"it" without naming the project,
  // carry over the prior active topic!
  const activeTopic =
    params.explicitTopic ?? (usesAnaphora ? inferredPreviousTopic : null);

  let resolvedQuery = params.question;
  if (usesAnaphora && activeTopic && !lower.includes(activeTopic.toLowerCase())) {
    resolvedQuery = `${params.question} ${activeTopic}`;
  } else if (
    params.intent === 'follow_up' &&
    params.history.length > 0
  ) {
    const lastUser = [...params.history].reverse().find((m) => m.role === 'user')?.content;
    if (lastUser) {
      resolvedQuery = `${lastUser} ${params.question}`;
    }
  }

  return {
    activeTopic,
    topicShifted,
    resolvedQuery,
  };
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
    'him',
    'he',
    'the',
    'and',
    'for',
    'with',
    'into',
    'this',
    'that',
    'its',
    'it',
    'more',
    'use',
    'used',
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

export function generateFollowUpSuggestions(params: {
  intent: QuestionIntent;
  activeTopic: string | null;
  effectiveMode: Exclude<PersonalityMode, 'auto'>;
  detectedLanguage?: ConcreteLanguage;
  sources: SourceAttribution[];
  groundingStatus: RagDiagnostics['groundingStatus'];
}): string[] {
  if (params.detectedLanguage === 'thanglish') {
    return [
      'Dhinesh oda technical skills enna?',
      'Campus Lost and Found project-la enna stack use pannirukaaru?',
      'Dhinesh oda career goals pathi sollu.',
    ];
  }

  if (params.detectedLanguage === 'ta') {
    return [
      'தினேஷ் பயன்படுத்தும் முக்கிய தொழில்நுட்பங்கள் என்ன?',
      'அவரது முக்கிய திட்டங்கள் பற்றி சொல்லுங்கள்.',
      'தினேஷின் தொழில் இலக்குகள் என்ன?',
    ];
  }

  if (params.detectedLanguage === 'hi') {
    return [
      'Dhinesh ki technical skills kya hain?',
      'Unke projects ke baare mein aur bataiye.',
      'Unke career goals kya hain?',
    ];
  }

  if (params.groundingStatus === 'unavailable') {
    return [
      'What technologies does Dhinesh specialize in?',
      'Tell me about his verified projects.',
      'What are Dhinesh Jayavel\'s career goals?',
    ];
  }

  if (params.activeTopic === 'Campus Lost and Found' || params.intent === 'projects') {
    const projectName =
      params.activeTopic && params.activeTopic !== 'Projects'
        ? params.activeTopic
        : 'his main project';
    return [
      `Which technologies did he use in ${projectName}?`,
      'What challenges or architecture decisions stood out in his projects?',
      'What internships or practical experience does Dhinesh have?',
    ];
  }

  if (params.intent === 'technical_skills') {
    return [
      'Tell me about a project where he applied these technologies.',
      'What programming languages and frameworks does he use most?',
      'Can you introduce Dhinesh to a technical recruiter?',
    ];
  }

  if (params.intent === 'experience_internships') {
    return [
      'What projects has Dhinesh built alongside his internships?',
      'What are his strongest technical skills?',
      'What are his career goals?',
    ];
  }

  if (params.effectiveMode === 'personal' || params.intent === 'hobbies_interests') {
    return [
      'What makes Dhinesh excited about building AI products?',
      'Tell me about his hobbies and interests.',
      'What projects has he built recently?',
    ];
  }

  return [
    'What technologies does Dhinesh know?',
    'Tell me about his Campus Lost and Found project.',
    'What are his career goals?',
  ];
}

function buildRollingSummary(params: {
  existingSummary: string | null;
  userMessage: string;
  activeTopic: string | null;
  intent: QuestionIntent;
  totalTurns: number;
}): string {
  const topics = new Set<string>();
  if (params.existingSummary) {
    const match = params.existingSummary.match(/Topics:\s*([^|]+)/i);
    if (match?.[1]) {
      match[1]
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((t) => topics.add(t));
    }
  }
  if (params.activeTopic) topics.add(params.activeTopic);
  else if (params.intent !== 'general_greeting') topics.add(params.intent);

  const topicList = Array.from(topics).slice(-6).join(', ') || 'General';
  const snippet =
    params.userMessage.length > 75
      ? `${params.userMessage.slice(0, 75)}...`
      : params.userMessage;

  return `Topics: ${topicList} | Turns: ${params.totalTurns} | Latest focus: "${snippet}"`;
}

export async function prepareRagContext(params: {
  message: string;
  mode: PersonalityMode;
  language: SupportedLanguage;
  history: ChatMessage[];
  priorTopic?: string | null;
  priorLanguage?: ConcreteLanguage | null;
  conversationSummary?: string | null;
  visitorMemory?: VisitorMemoryProfile | null;
  includeUnverifiedPreview?: boolean;
  customSystemPromptOverride?: string;
}) {
  const runtimeCfg = getRuntimeConfigSync();
  const effectiveRequestedLang =
    params.language === 'auto' &&
    params.visitorMemory?.allowLongTermMemory &&
    params.visitorMemory.preferredLanguage !== 'auto'
      ? params.visitorMemory.preferredLanguage
      : params.language === 'auto' && runtimeCfg.language.defaultLanguage !== 'auto'
        ? runtimeCfg.language.defaultLanguage
        : params.language;

  const effectiveRequestedMode =
    params.mode === 'auto' &&
    params.visitorMemory?.allowLongTermMemory &&
    params.visitorMemory.preferredMode !== 'auto'
      ? params.visitorMemory.preferredMode
      : params.mode === 'auto' && runtimeCfg.personality.defaultMode !== 'auto'
        ? runtimeCfg.personality.defaultMode
        : params.mode;

  const fallbackPrevLang =
    params.priorLanguage ??
    [...params.history].reverse().find((m) => m.detectedLanguage)?.detectedLanguage ??
    null;

  // Step 2: Multilingual Language Detection & Follow-up Preservation
  const langDetection = detectMultilingualLanguage({
    text: params.message,
    requestedLanguage: effectiveRequestedLang,
    previousLanguage: fallbackPrevLang,
    extraLanguages: env.extraLanguages,
  });
  const detectedLanguage = langDetection.detectedLanguage;

  // Step 2b: Cross-lingual concept expansion so Tamil/Thanglish/Hindi map to English KB
  const expandedMessage = expandMultilingualQuery(params.message);

  // Step 3: Intent & Explicit Topic Classification (runs on expanded cross-lingual text)
  const classification = classifyQuestionIntent(expandedMessage, params.history);
  const effectiveMode =
    effectiveRequestedMode === 'auto'
      ? classification.effectiveMode
      : effectiveRequestedMode;

  // Step 4: Context Resolution (pronouns, follow-ups, topic shifts)
  const contextResolved = resolveConversationalContext({
    question: expandedMessage,
    intent: classification.intent,
    explicitTopic: classification.explicitTopic,
    priorTopic: params.priorTopic ?? null,
    history: params.history,
  });

  const blockedSummary = {
    unverifiedBlocked: 0,
    outdatedBlocked: 0,
    missingBlocked: 0,
    privateBlocked: 0,
  };

  const visitorMemoryNotes =
    params.visitorMemory?.allowLongTermMemory
      ? [
          ...(params.visitorMemory.rememberedTopics.length > 0
            ? [
                `Previously explored topics: ${params.visitorMemory.rememberedTopics.join(', ')}`,
              ]
            : []),
          ...params.visitorMemory.notes,
        ]
      : [];

  if (classification.intent === 'general_greeting') {
    const diagnostics: RagDiagnostics = {
      detectedLanguage,
      languageSource: langDetection.languageSource,
      isMixedLanguage: langDetection.isMixedLanguage,
      intent: classification.intent,
      activeTopic: contextResolved.activeTopic,
      topicShifted: contextResolved.topicShifted,
      resolvedQuery: contextResolved.resolvedQuery,
      targetCategories: [],
      retrievedCount: 0,
      blockedSummary,
      conflictDetected: false,
      groundingStatus: 'greeting',
      sources: [],
    };

    const systemPrompt = buildJDAISystemPrompt({
      mode: effectiveMode,
      language: effectiveRequestedLang,
      detectedLanguage,
      isMixedLanguage: langDetection.isMixedLanguage,
      extraLanguages: env.extraLanguages,
      intent: classification.intent,
      activeTopic: contextResolved.activeTopic,
      conversationSummary: params.conversationSummary,
      visitorMemoryNotes,
      groundingStatus: 'greeting',
      customPersonaNotes: runtimeCfg.personality.customPersonaNotes,
      systemPromptOverride:
        params.customSystemPromptOverride ?? runtimeCfg.ai.systemPromptOverride,
      contextChunks: [],
    });

    return {
      detectedLanguage,
      effectiveMode,
      intent: classification.intent,
      activeTopic: contextResolved.activeTopic,
      diagnostics,
      systemPrompt,
      followUpSuggestions: generateFollowUpSuggestions({
        intent: classification.intent,
        activeTopic: contextResolved.activeTopic,
        effectiveMode,
        detectedLanguage,
        sources: [],
        groundingStatus: 'greeting',
      }),
    };
  }

  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();
  const queryEmbedding = await embeddingService.embedText(
    contextResolved.resolvedQuery
  );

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
      contextResolved.resolvedQuery,
      `${c.title} ${c.content}`,
      classification.intent === 'identity_intro'
    );
  const categoryBoost = classification.targetCategories.includes(c.category)
      ? 0.12
      : 0;
    const topicTitleBoost =
      contextResolved.activeTopic &&
      c.title.toLowerCase().includes(contextResolved.activeTopic.toLowerCase())
        ? 0.28
        : 0;
    const relevance = Number(
      Math.min(
        1,
        row.similarity * 0.55 + kwScore * 0.45 + categoryBoost + topicTitleBoost
      ).toFixed(4)
    );

    const threshold = runtimeCfg.rag.similarityThreshold;
    const seemsRelevant =
      kwScore >= 0.25 || row.similarity >= Math.max(0.32, threshold);

    if (!c.ragEnabled) continue;

    if (!isPubliclyAccessible && !params.includeUnverifiedPreview) {
      if (seemsRelevant) blockedSummary.privateBlocked += 1;
      continue;
    }

    if (!isVerified && !c.allowPublicOverride && !params.includeUnverifiedPreview) {
      if (seemsRelevant) {
        if (c.verificationStatus === 'unverified') blockedSummary.unverifiedBlocked += 1;
        else if (c.verificationStatus === 'outdated') blockedSummary.outdatedBlocked += 1;
        else if (c.verificationStatus === 'missing') blockedSummary.missingBlocked += 1;
      }
      continue;
    }

    // Never pad context with unrelated documents, while allowing explicit primary-intent category matches
    const isPrimaryCategoryMatch =
      classification.targetCategories[0] === c.category;
    const passesThreshold =
      kwScore >= 0.2 ||
      row.similarity >= Math.max(0.32, threshold) ||
      isPrimaryCategoryMatch;

    if (!passesThreshold || (!isPrimaryCategoryMatch && relevance < threshold)) {
      continue;
    }

    scored.push({ chunk: c, relevance });
  }

  scored.sort((a, b) => b.relevance - a.relevance);
  const effectiveTopK =
    classification.intent === 'projects'
      ? Math.max(runtimeCfg.rag.topK, 8)
      : runtimeCfg.rag.topK;
  const selected = scored.slice(0, effectiveTopK);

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

  const resolvedActiveTopic =
    contextResolved.activeTopic ?? selected[0]?.chunk.title ?? null;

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
    languageSource: langDetection.languageSource,
    isMixedLanguage: langDetection.isMixedLanguage,
    intent: classification.intent,
    activeTopic: resolvedActiveTopic,
    topicShifted: contextResolved.topicShifted,
    resolvedQuery: contextResolved.resolvedQuery,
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
    language: effectiveRequestedLang,
    detectedLanguage,
    isMixedLanguage: langDetection.isMixedLanguage,
    extraLanguages: env.extraLanguages,
    intent: classification.intent,
    activeTopic: resolvedActiveTopic,
    conversationSummary: params.conversationSummary,
    visitorMemoryNotes,
    groundingStatus,
    conflictSummary: conflict.conflictSummary,
    customPersonaNotes: runtimeCfg.personality.customPersonaNotes,
    systemPromptOverride:
      params.customSystemPromptOverride ?? runtimeCfg.ai.systemPromptOverride,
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
    activeTopic: resolvedActiveTopic,
    diagnostics,
    systemPrompt,
    followUpSuggestions: generateFollowUpSuggestions({
      intent: classification.intent,
      activeTopic: resolvedActiveTopic,
      effectiveMode,
      detectedLanguage,
      sources,
      groundingStatus,
    }),
  };
}

async function finalizeConversationTurn(params: {
  conversationId?: string;
  sessionId?: string;
  userMessageText: string;
  skipUserAppend?: boolean;
  regeneratedFromId?: string | null;
  mode: PersonalityMode;
  language: SupportedLanguage;
  rag: Awaited<ReturnType<typeof prepareRagContext>>;
  inference: {
    content: string;
    model: string;
    provider: string;
    usage?: ChatMessage['usage'];
  };
  visitorMemory: VisitorMemoryProfile | null;
}): Promise<ChatResponse> {
  const convStore = getConversationStore();

  const existing = params.conversationId
    ? await convStore.getConversation(params.conversationId, params.sessionId)
    : null;

  const conversation = await convStore.ensureConversation({
    conversationId: params.conversationId,
    sessionId: params.sessionId,
    title:
      params.userMessageText.length > 42
        ? `${params.userMessageText.slice(0, 42)}...`
        : params.userMessageText,
    mode: params.mode,
    language: params.language,
  });

  if (!params.skipUserAppend) {
    await convStore.appendMessage({
      id: crypto.randomUUID(),
      conversationId: conversation.id,
      role: 'user',
      content: params.userMessageText,
      detectedLanguage: params.rag.detectedLanguage,
      effectiveMode: params.rag.effectiveMode,
      intent: params.rag.intent,
      createdAt: new Date().toISOString(),
    });
  }

  const validatedOutput = validateAIResponseContent(params.inference.content);
  if (validatedOutput.redacted) {
    recordAISecurityEvent({ outputRedacted: true });
  }

  const assistantMsg: ChatMessage = {
    id: crypto.randomUUID(),
    conversationId: conversation.id,
    role: 'assistant',
    content: validatedOutput.content,
    detectedLanguage: params.rag.detectedLanguage,
    effectiveMode: params.rag.effectiveMode,
    intent: params.rag.intent,
    sources: params.rag.diagnostics.sources,
    ragDiagnostics: params.rag.diagnostics,
    followUpSuggestions: params.rag.followUpSuggestions,
    feedback: null,
    regeneratedFromId: params.regeneratedFromId ?? null,
    usage: params.inference.usage,
    model: params.inference.model,
    provider: params.inference.provider,
    createdAt: new Date().toISOString(),
  };

  await convStore.appendMessage(assistantMsg);

  const nextSummary =
    conversation.memoryEnabled !== false
      ? buildRollingSummary({
          existingSummary: existing?.conversation.summary ?? null,
          userMessage: params.userMessageText,
          activeTopic: params.rag.activeTopic,
          intent: params.rag.intent,
          totalTurns: (existing?.messages.length ?? 0) + (params.skipUserAppend ? 1 : 2),
        })
      : null;

  const updatedConv =
    (await convStore.updateConversationMeta(
      conversation.id,
      {
        summary: nextSummary,
        activeTopic: params.rag.activeTopic,
        lastDetectedLanguage: params.rag.detectedLanguage,
        personalityMode: params.mode,
        language: params.language,
      },
      params.sessionId
    )) ?? conversation;

  // Update opt-in long-term visitor memory strictly separate from Dhinesh's KB
  if (
    params.sessionId &&
    params.visitorMemory?.allowLongTermMemory &&
    params.rag.activeTopic
  ) {
    const updatedTopics = Array.from(
      new Set([...params.visitorMemory.rememberedTopics, params.rag.activeTopic])
    ).slice(-10);
    await convStore.updateVisitorMemory(params.sessionId, {
      rememberedTopics: updatedTopics,
      preferredMode: params.mode,
      preferredLanguage: params.language,
    });
  }

  return {
    conversationId: updatedConv.id,
    conversation: updatedConv,
    message: assistantMsg,
    detectedLanguage: params.rag.detectedLanguage,
    effectiveMode: params.rag.effectiveMode,
    intent: params.rag.intent,
    sources: params.rag.diagnostics.sources,
    followUpSuggestions: params.rag.followUpSuggestions,
    ragDiagnostics: params.rag.diagnostics,
    usage: params.inference.usage,
  };
}

function enforcePromptSecurity(message: string): void {
  const scan = detectPromptInjectionAndAbuse(message);
  if (scan.abuseBlocked) {
    recordAISecurityEvent({ abuseBlocked: true, injectionFlagged: scan.flagged });
    throw new AppError(
      scan.reason ?? 'Message blocked by AI safety and abuse policy.',
      400,
      'PROMPT_ABUSE_BLOCKED',
      { patternsMatched: scan.patternsMatched }
    );
  }
  if (scan.flagged) {
    recordAISecurityEvent({ injectionFlagged: true });
  }
}

export async function executeRagChat(params: {
  message: string;
  conversationId?: string;
  sessionId?: string;
  mode: PersonalityMode;
  language: SupportedLanguage;
  signal?: AbortSignal;
}): Promise<ChatResponse> {
  enforcePromptSecurity(params.message);
  const convStore = getConversationStore();
  const existingDetail = params.conversationId
    ? await convStore.getConversation(params.conversationId, params.sessionId)
    : null;

  const memoryEnabled = existingDetail?.conversation.memoryEnabled ?? true;
  const history = memoryEnabled
    ? existingDetail?.messages.slice(-8) ?? []
    : [];

  const visitorMemory = params.sessionId
    ? await convStore.getVisitorMemory(params.sessionId)
    : null;

  const rag = await prepareRagContext({
    message: params.message,
    mode: params.mode,
    language: params.language,
    history,
    priorTopic: memoryEnabled ? existingDetail?.conversation.activeTopic : null,
    priorLanguage: existingDetail?.conversation.lastDetectedLanguage ?? null,
    conversationSummary: memoryEnabled
      ? existingDetail?.conversation.summary
      : null,
    visitorMemory,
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

  const inference = await runLLMInference({
    messages: llmMessages,
    mode: rag.effectiveMode,
    language: rag.detectedLanguage,
    signal: params.signal,
    diagnosticContext: {
      ragDiagnostics: rag.diagnostics,
      detectedLanguage: rag.detectedLanguage,
      effectiveMode: rag.effectiveMode,
      intent: rag.intent,
      followUpSuggestions: rag.followUpSuggestions,
    },
  });

  return finalizeConversationTurn({
    conversationId: params.conversationId,
    sessionId: params.sessionId,
    userMessageText: params.message,
    mode: params.mode,
    language: params.language,
    rag,
    inference,
    visitorMemory,
  });
}

export async function executeRagChatStream(
  params: {
    message: string;
    conversationId?: string;
    sessionId?: string;
    mode: PersonalityMode;
    language: SupportedLanguage;
    signal?: AbortSignal;
  },
  emit: (event: ChatStreamEvent) => void
): Promise<void> {
  enforcePromptSecurity(params.message);
  const convStore = getConversationStore();
  const existingDetail = params.conversationId
    ? await convStore.getConversation(params.conversationId, params.sessionId)
    : null;

  const memoryEnabled = existingDetail?.conversation.memoryEnabled ?? true;
  const history = memoryEnabled
    ? existingDetail?.messages.slice(-8) ?? []
    : [];

  const visitorMemory = params.sessionId
    ? await convStore.getVisitorMemory(params.sessionId)
    : null;

  const rag = await prepareRagContext({
    message: params.message,
    mode: params.mode,
    language: params.language,
    history,
    priorTopic: memoryEnabled ? existingDetail?.conversation.activeTopic : null,
    priorLanguage: existingDetail?.conversation.lastDetectedLanguage ?? null,
    conversationSummary: memoryEnabled
      ? existingDetail?.conversation.summary
      : null,
    visitorMemory,
  });

  emit({
    type: 'meta',
    conversationId: params.conversationId ?? 'pending',
    detectedLanguage: rag.detectedLanguage,
    effectiveMode: rag.effectiveMode,
    intent: rag.intent,
    sources: rag.diagnostics.sources,
    ragDiagnostics: rag.diagnostics,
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

  const inference = await runLLMInferenceStream(
    {
      messages: llmMessages,
      mode: rag.effectiveMode,
      language: rag.detectedLanguage,
      signal: params.signal,
      diagnosticContext: {
        ragDiagnostics: rag.diagnostics,
        detectedLanguage: rag.detectedLanguage,
        effectiveMode: rag.effectiveMode,
        intent: rag.intent,
        followUpSuggestions: rag.followUpSuggestions,
      },
    },
    (text) => emit({ type: 'delta', text: validateAndRedactAIOutput(text).content })
  );

  const finalResponse = await finalizeConversationTurn({
    conversationId: params.conversationId,
    sessionId: params.sessionId,
    userMessageText: params.message,
    mode: params.mode,
    language: params.language,
    rag,
    inference,
    visitorMemory,
  });

  emit({ type: 'done', response: finalResponse });
}

export async function regenerateRagReply(params: {
  conversationId: string;
  assistantMessageId?: string;
  sessionId?: string;
  mode?: PersonalityMode;
  language?: SupportedLanguage;
  signal?: AbortSignal;
}): Promise<ChatResponse> {
  const convStore = getConversationStore();
  const detail = await convStore.getConversation(
    params.conversationId,
    params.sessionId
  );

  if (!detail) {
    throw new AppError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
  }

  const msgs = detail.messages;
  let targetIdx = msgs.length - 1;
  if (params.assistantMessageId) {
    const idx = msgs.findIndex((m) => m.id === params.assistantMessageId);
    if (idx >= 0) targetIdx = idx;
  }

  // Find the preceding user message
  let userIdx = -1;
  for (let i = targetIdx; i >= 0; i -= 1) {
    if (msgs[i]?.role === 'user') {
      userIdx = i;
      break;
    }
  }

  if (userIdx < 0) {
    throw new AppError(
      'No user prompt found in this conversation to regenerate.',
      400,
      'NO_USER_PROMPT_TO_REGENERATE'
    );
  }

  const userPrompt = msgs[userIdx]!.content;
  enforcePromptSecurity(userPrompt);
  const priorHistory = msgs.slice(0, userIdx).slice(-8);
  const mode = params.mode ?? detail.conversation.personalityMode;
  const language = params.language ?? detail.conversation.language;

  const visitorMemory = params.sessionId
    ? await convStore.getVisitorMemory(params.sessionId)
    : null;

  const rag = await prepareRagContext({
    message: userPrompt,
    mode,
    language,
    history: priorHistory,
    priorTopic: detail.conversation.activeTopic,
    priorLanguage: detail.conversation.lastDetectedLanguage ?? null,
    conversationSummary: detail.conversation.summary,
    visitorMemory,
  });

  const llmMessages: AIMessage[] = [
    { role: 'system', content: rag.systemPrompt },
    ...priorHistory
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    { role: 'user', content: userPrompt },
  ];

  const inference = await runLLMInference({
    messages: llmMessages,
    mode: rag.effectiveMode,
    language: rag.detectedLanguage,
    signal: params.signal,
    diagnosticContext: {
      ragDiagnostics: rag.diagnostics,
      detectedLanguage: rag.detectedLanguage,
      effectiveMode: rag.effectiveMode,
      intent: rag.intent,
      followUpSuggestions: rag.followUpSuggestions,
    },
  });

  return finalizeConversationTurn({
    conversationId: detail.conversation.id,
    sessionId: params.sessionId,
    userMessageText: userPrompt,
    skipUserAppend: true,
    regeneratedFromId:
      params.assistantMessageId ??
      (msgs[targetIdx]?.role === 'assistant' ? msgs[targetIdx]?.id : null),
    mode,
    language,
    rag,
    inference,
    visitorMemory,
  });
}
