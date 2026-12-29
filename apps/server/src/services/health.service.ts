import type { DashboardOverview, HealthResponse } from '@jd-ai/shared';
import { checkSupabaseConnectivity, getSupabaseStatus } from '../config/supabase.js';
import { getAIStatus } from './ai.service.js';
import { getMonitoringMetricsSummary } from './monitoring.service.js';

export const CURRENT_PHASE = 'Phase 9 — Security & Performance Optimization';

export async function getHealthSnapshot(): Promise<HealthResponse> {
  const supabase = await checkSupabaseConnectivity();
  const ai = getAIStatus();
  const monitoring = getMonitoringMetricsSummary();

  return {
    status: 'ok',
    service: 'jd-ai-server',
    version: '0.1.0',
    phase: CURRENT_PHASE,
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.round(process.uptime()),
    dependencies: {
      supabase,
      ai: {
        configured: ai.configured,
        status: ai.status,
        details: ai.details,
      },
    },
    monitoring,
  };
}

export function getDashboardOverview(): DashboardOverview {
  const supabase = getSupabaseStatus();
  const ai = getAIStatus();

  return {
    systemStatus: 'ok',
    phase: CURRENT_PHASE,
    supabase,
    ai: {
      configured: ai.configured,
      status: ai.status,
      details: ai.details,
    },
    avatar: {
      modesSupported: ['3d', 'photo'],
      animationStates: ['idle', 'listening', 'thinking', 'speaking'],
    },
    activeModules: [
      {
        id: 'foundation-api',
        name: 'Express API & Security Layer',
        status: 'active',
        phaseTarget: 'Phase 1',
        description: 'Health telemetry, CORS, Helmet, rate limiting, Zod validation, error handling.',
      },
      {
        id: 'chat-module',
        name: 'Modular Chat & 12-Step RAG Engine',
        status: 'active',
        phaseTarget: 'Phase 3',
        description:
          'Language/intent routing, pgvector retrieval, verification guardrails, conflict checks, and source attribution active.',
      },
      {
        id: 'avatar-module',
        name: 'Interactive AI Avatar Stage',
        status: 'foundation',
        phaseTarget: 'Phase 1 -> Phase 5/6',
        description: 'Independent 3D/Photo state machine ready for Three.js & voice sync.',
      },
      {
        id: 'supabase-db',
        name: 'Personal Knowledge & pgvector',
        status: 'active',
        phaseTarget: 'Phase 2',
        description:
          supabase.configured
            ? 'Supabase PostgreSQL + pgvector knowledge base, 13 categories, and document pipeline active.'
            : '13-category knowledge CRUD, 10-step document pipeline & 768d vector store active via local fallback (set SUPABASE_URL for cloud pgvector).',
      },
      {
        id: 'ai-core',
        name: 'Modular AI Provider Core',
        status: ai.configured ? 'active' : 'foundation',
        phaseTarget: 'Phase 3',
        description:
          ai.configured
            ? 'Live Gemini/OpenAI inference with timeout, retries, and token monitoring active.'
            : 'Gemini/OpenAI REST adapters with timeout, retries, and token telemetry ready (set GEMINI_API_KEY/OPENAI_API_KEY to activate live LLM calls).',
      },
    ],
  };
}
