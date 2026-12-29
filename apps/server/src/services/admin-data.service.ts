import {
  KNOWLEDGE_CATEGORIES,
  type AdminAnalyticsData,
  type AdminConversationListItem,
  type AdminOverviewStats,
  type AdminPlaygroundModeRun,
  type AdminPlaygroundRequest,
  type AdminPlaygroundResponse,
  type KnowledgeCategory,
  type PersonalityMode,
} from '@jd-ai/shared';
import { getAIStatus, getTokenTelemetry, runLLMInference } from './ai.service.js';
import { getAuthBackendName } from './admin-auth.service.js';
import { getConversationStore } from './conversation-store.js';
import { getKnowledgeOverviewStats } from './knowledge.service.js';
import { getKnowledgeStore } from './knowledge-store.js';
import { prepareRagContext } from './rag.service.js';

export async function getAdminOverviewStats(): Promise<AdminOverviewStats> {
  const convStore = getConversationStore();
  const kStore = getKnowledgeStore();

  const [snapshot, knowledgeStats] = await Promise.all([
    convStore.getAdminSnapshot(),
    getKnowledgeOverviewStats(),
  ]);

  const messagesByConv = new Map<string, typeof snapshot.messages>();
  let userMessages = 0;
  let assistantMessages = 0;
  let positiveFeedback = 0;
  let negativeFeedback = 0;

  for (const m of snapshot.messages) {
    if (m.role === 'user') userMessages += 1;
    else if (m.role === 'assistant') assistantMessages += 1;

    if (m.feedback === 'up') positiveFeedback += 1;
    else if (m.feedback === 'down') negativeFeedback += 1;

    const list = messagesByConv.get(m.conversationId) ?? [];
    list.push(m);
    messagesByConv.set(m.conversationId, list);
  }

  const recentConversations = snapshot.conversations.slice(0, 10).map((conv) => {
    const msgs = (messagesByConv.get(conv.id) ?? []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    );
    return {
      ...conv,
      messageCount: msgs.length,
      lastMessagePreview: msgs[0]?.content.slice(0, 120) ?? null,
    };
  });

  return {
    totalConversations: snapshot.conversations.length,
    totalMessages: snapshot.messages.length,
    userMessages,
    assistantMessages,
    positiveFeedback,
    negativeFeedback,
    totalKnowledgeEntries: knowledgeStats.totalItems,
    verifiedKnowledgeEntries: knowledgeStats.verifiedItems,
    publicKnowledgeEntries: Math.max(0, knowledgeStats.totalItems - knowledgeStats.privateItems),
    totalUploadedDocuments: knowledgeStats.totalDocuments,
    indexedDocuments: knowledgeStats.indexedDocuments,
    failedDocuments: knowledgeStats.failedDocuments,
    processingDocuments: Math.max(
      0,
      knowledgeStats.totalDocuments -
        knowledgeStats.indexedDocuments -
        knowledgeStats.failedDocuments
    ),
    totalChunks: knowledgeStats.totalChunks,
    aiUsage: getTokenTelemetry(),
    recentConversations,
    storageBackend: convStore.backendName,
    knowledgeBackend: kStore.backendName,
    authBackend: getAuthBackendName(),
  };
}

export async function getAdminAnalytics(): Promise<AdminAnalyticsData> {
  const convStore = getConversationStore();
  const kStore = getKnowledgeStore();

  const [snapshot, items] = await Promise.all([
    convStore.getAdminSnapshot(),
    kStore.listItems(),
  ]);

  const langCounts = new Map<string, number>();
  const modeCounts = new Map<string, number>();
  const intentCounts = new Map<string, number>();
  const dayMap = new Map<string, { userMessages: number; assistantMessages: number }>();

  let up = 0;
  let down = 0;
  let unrated = 0;

  for (const m of snapshot.messages) {
    const dayKey = m.createdAt.slice(0, 10);
    const dayEntry = dayMap.get(dayKey) ?? { userMessages: 0, assistantMessages: 0 };
    if (m.role === 'user') {
      dayEntry.userMessages += 1;
    } else if (m.role === 'assistant') {
      dayEntry.assistantMessages += 1;
      if (m.feedback === 'up') up += 1;
      else if (m.feedback === 'down') down += 1;
      else unrated += 1;
    }
    dayMap.set(dayKey, dayEntry);

    if (m.detectedLanguage) {
      langCounts.set(m.detectedLanguage, (langCounts.get(m.detectedLanguage) ?? 0) + 1);
    }
    if (m.effectiveMode) {
      modeCounts.set(m.effectiveMode, (modeCounts.get(m.effectiveMode) ?? 0) + 1);
    }
    if (m.intent) {
      intentCounts.set(m.intent, (intentCounts.get(m.intent) ?? 0) + 1);
    }
  }

  const categoryCounts = new Map<
    KnowledgeCategory,
    { items: number; verified: number; publicCount: number }
  >();
  for (const cat of KNOWLEDGE_CATEGORIES) {
    categoryCounts.set(cat.id, { items: 0, verified: 0, publicCount: 0 });
  }
  for (const item of items) {
    const entry = categoryCounts.get(item.category);
    if (!entry) continue;
    entry.items += 1;
    if (item.verificationStatus === 'verified') entry.verified += 1;
    if (item.isPublic || item.allowPublicOverride) entry.publicCount += 1;
  }

  const toSortedPairs = (map: Map<string, number>) =>
    Array.from(map.entries())
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count);

  const sessionSet = new Set(
    snapshot.conversations
      .map((c) => c.visitorSessionId)
      .filter((s): s is string => Boolean(s))
  );

  return {
    totalSessions: Math.max(sessionSet.size, snapshot.visitorMemories.length),
    longTermMemoryOptInCount: snapshot.visitorMemories.filter(
      (m) => m.allowLongTermMemory
    ).length,
    languageBreakdown: toSortedPairs(langCounts).map((x) => ({
      language: x.key,
      count: x.count,
    })),
    modeBreakdown: toSortedPairs(modeCounts).map((x) => ({
      mode: x.key,
      count: x.count,
    })),
    intentBreakdown: toSortedPairs(intentCounts).map((x) => ({
      intent: x.key,
      count: x.count,
    })),
    knowledgeCategoryBreakdown: KNOWLEDGE_CATEGORIES.map((c) => ({
      category: c.id,
      ...(categoryCounts.get(c.id) ?? { items: 0, verified: 0, publicCount: 0 }),
    })),
    feedbackSummary: { up, down, unrated },
    dailyActivity: Array.from(dayMap.entries())
      .map(([date, counts]) => ({ date, ...counts }))
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14),
  };
}

export async function listAdminConversations(query?: string): Promise<AdminConversationListItem[]> {
  const convStore = getConversationStore();
  const snapshot = await convStore.getAdminSnapshot();
  const qLower = query?.trim().toLowerCase() ?? '';

  const msgsByConv = new Map<string, typeof snapshot.messages>();
  for (const m of snapshot.messages) {
    const arr = msgsByConv.get(m.conversationId) ?? [];
    arr.push(m);
    msgsByConv.set(m.conversationId, arr);
  }

  return snapshot.conversations
    .filter((c) => {
      if (!qLower) return true;
      const msgsText = (msgsByConv.get(c.id) ?? []).map((m) => m.content).join(' ');
      return `${c.title} ${c.summary ?? ''} ${c.activeTopic ?? ''} ${c.visitorSessionId ?? ''} ${msgsText}`
        .toLowerCase()
        .includes(qLower);
    })
    .map((conv) => {
      const msgs = (msgsByConv.get(conv.id) ?? []).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt)
      );
      return {
        ...conv,
        messageCount: msgs.length,
        lastMessagePreview: msgs[0]?.content.slice(0, 140) ?? null,
      };
    });
}

async function runSinglePlaygroundPass(params: {
  question: string;
  mode: PersonalityMode;
  language: string;
  includeUnverifiedPreview?: boolean;
  customSystemPromptOverride?: string;
}) {
  const rag = await prepareRagContext({
    message: params.question,
    mode: params.mode,
    language: params.language,
    history: [],
    includeUnverifiedPreview: params.includeUnverifiedPreview,
    customSystemPromptOverride: params.customSystemPromptOverride,
  });

  let answer: string | null = null;
  let provider: string | null = getAIStatus().activeProvider;
  let model: string | null = getAIStatus().activeModel;
  let usage = null;
  let aiError: string | null = null;

  try {
    const res = await runLLMInference({
      messages: [
        { role: 'system', content: rag.systemPrompt },
        { role: 'user', content: params.question },
      ],
      mode: params.mode,
      language: params.language,
      diagnosticContext: {
        ragDiagnostics: rag.diagnostics,
      },
    });
    answer = res.content;
    provider = res.provider;
    model = res.model;
    usage = res.usage ?? null;
  } catch (err) {
    aiError = err instanceof Error ? err.message : 'LLM execution unavailable.';
  }

  return { rag, answer, provider, model, usage, aiError };
}

export async function runAdminPlayground(
  req: AdminPlaygroundRequest
): Promise<AdminPlaygroundResponse> {
  const requestedMode: PersonalityMode = req.mode ?? 'auto';
  const requestedLanguage = req.language ?? 'auto';

  const primary = await runSinglePlaygroundPass({
    question: req.question,
    mode: requestedMode,
    language: requestedLanguage,
    includeUnverifiedPreview: req.includeUnverifiedPreview,
    customSystemPromptOverride: req.customSystemPromptOverride,
  });

  const unverifiedCandidatesCount =
    primary.rag.diagnostics.blockedSummary.unverifiedBlocked +
    primary.rag.diagnostics.blockedSummary.outdatedBlocked +
    primary.rag.diagnostics.blockedSummary.privateBlocked;

  let modeComparisons: AdminPlaygroundModeRun[] | undefined;

  if (req.compareModes) {
    const modesToCompare: Array<Exclude<PersonalityMode, 'auto'>> = [
      'personal',
      'professional',
    ];
    modeComparisons = [];
    for (const m of modesToCompare) {
      const run = await runSinglePlaygroundPass({
        question: req.question,
        mode: m,
        language: requestedLanguage,
        includeUnverifiedPreview: req.includeUnverifiedPreview,
        customSystemPromptOverride: req.customSystemPromptOverride,
      });
      modeComparisons.push({
        mode: m,
        answer: run.answer,
        provider: run.provider,
        model: run.model,
        usage: run.usage,
        aiError: run.aiError,
        systemPromptPreview: run.rag.systemPrompt,
      });
    }
  }

  return {
    question: req.question,
    requestedMode,
    effectiveMode: primary.rag.effectiveMode,
    requestedLanguage,
    detectedLanguage: primary.rag.detectedLanguage,
    ragDiagnostics: primary.rag.diagnostics,
    systemPromptPreview: primary.rag.systemPrompt,
    unverifiedCandidatesCount,
    answer: primary.answer,
    provider: primary.provider,
    model: primary.model,
    usage: primary.usage,
    aiError: primary.aiError,
    modeComparisons,
  };
}
