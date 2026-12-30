export const EMBEDDING_DIMENSIONS = 768;

export interface EmbeddingResult {
  vector: number[];
  provider: string;
  model: string;
  isSemanticModel: boolean;
}

export interface EmbeddingServiceConfig {
  preferredProvider?: 'gemini' | 'openai' | 'local';
  geminiApiKey?: string;
  openaiApiKey?: string;
  model?: string;
}

function normalizeVector(vec: number[]): number[] {
  let norm = 0;
  for (const val of vec) {
    norm += val * val;
  }
  const mag = Math.sqrt(norm);
  if (mag === 0) return vec;
  return vec.map((val) => Number((val / mag).toFixed(6)));
}

function hashToken(token: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < token.length; i += 1) {
    h ^= token.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

/**
 * Deterministic 768-dim feature hashing embedding for offline/unconfigured local dev.
 * Transparently labeled `local-deterministic-768` so it is never mistaken for cloud LLM embeddings.
 */
export function generateDeterministicEmbedding(text: string): number[] {
  const vec = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  const normalized = text.toLowerCase().replace(/[^a-z0-9\u0B80-\u0BFF\u0900-\u097F\s]/g, ' ');
  const tokens = normalized.split(/\s+/).filter(Boolean);

  for (const token of tokens) {
    const idx1 = hashToken(token, 2166136261) % EMBEDDING_DIMENSIONS;
    const sign1 = (hashToken(token, 97) & 1) === 0 ? 1 : -1;
    vec[idx1] = (vec[idx1] ?? 0) + sign1 * 1.5;

    // Character trigrams for partial / morphological overlap
    for (let i = 0; i <= token.length - 3; i += 1) {
      const trigram = token.slice(i, i + 3);
      const idx2 = hashToken(trigram, 374761393) % EMBEDDING_DIMENSIONS;
      const sign2 = (hashToken(trigram, 53) & 1) === 0 ? 1 : -1;
      vec[idx2] = (vec[idx2] ?? 0) + sign2 * 0.5;
    }
  }

  return normalizeVector(vec);
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let magA = 0;
  let magB = 0;
  for (let i = 0; i < len; i += 1) {
    const va = a[i] ?? 0;
    const vb = b[i] ?? 0;
    dot += va * vb;
    magA += va * va;
    magB += vb * vb;
  }
  const denom = Math.sqrt(magA) * Math.sqrt(magB);
  return denom === 0 ? 0 : dot / denom;
}

export class EmbeddingService {
  private static readonly MAX_CACHE_ENTRIES = 250;
  private static readonly CACHE_TTL_MS = 10 * 60_000;
  private static readonly cache = new Map<
    string,
    { result: EmbeddingResult; expiresAt: number }
  >();
  private static cacheHits = 0;
  private static cacheMisses = 0;

  private readonly preferredProvider: 'gemini' | 'openai' | 'local';
  private readonly geminiApiKey?: string;
  private readonly openaiApiKey?: string;
  private readonly model?: string;

  public static getCacheStats() {
    return {
      size: EmbeddingService.cache.size,
      maxEntries: EmbeddingService.MAX_CACHE_ENTRIES,
      ttlMs: EmbeddingService.CACHE_TTL_MS,
      hits: EmbeddingService.cacheHits,
      misses: EmbeddingService.cacheMisses,
    };
  }

  public static clearCache() {
    EmbeddingService.cache.clear();
  }

  constructor(config: EmbeddingServiceConfig = {}) {
    this.preferredProvider = config.preferredProvider ?? 'gemini';
    this.geminiApiKey = config.geminiApiKey?.trim() || undefined;
    this.openaiApiKey = config.openaiApiKey?.trim() || undefined;
    this.model = config.model?.trim() || undefined;
  }

  public getActiveProviderInfo(): {
    provider: string;
    model: string;
    isSemanticModel: boolean;
    dimensions: number;
  } {
    if (this.preferredProvider === 'gemini' && this.geminiApiKey) {
      return {
        provider: 'gemini',
        model: this.model || 'gemini-embedding-001',
        isSemanticModel: true,
        dimensions: EMBEDDING_DIMENSIONS,
      };
    }

    if (this.preferredProvider === 'openai' && this.openaiApiKey) {
      return {
        provider: 'openai',
        model: this.model || 'text-embedding-3-small',
        isSemanticModel: true,
        dimensions: EMBEDDING_DIMENSIONS,
      };
    }

    return {
      provider: 'local-deterministic-768',
      model: 'hashed-trigram-768',
      isSemanticModel: false,
      dimensions: EMBEDDING_DIMENSIONS,
    };
  }

  public async embedText(text: string): Promise<EmbeddingResult> {
    const info = this.getActiveProviderInfo();
    const cacheKey = `${info.provider}:${info.model}:${text.trim().toLowerCase()}`;
    const now = Date.now();
    const cached = EmbeddingService.cache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      EmbeddingService.cacheHits += 1;
      // Refresh LRU insertion order
      EmbeddingService.cache.delete(cacheKey);
      EmbeddingService.cache.set(cacheKey, cached);
      return cached.result;
    }

    EmbeddingService.cacheMisses += 1;
    const computed = await this.computeEmbedding(text, info);
    if (EmbeddingService.cache.size >= EmbeddingService.MAX_CACHE_ENTRIES) {
      const oldestKey = EmbeddingService.cache.keys().next().value;
      if (oldestKey !== undefined) EmbeddingService.cache.delete(oldestKey);
    }
    EmbeddingService.cache.set(cacheKey, {
      result: computed,
      expiresAt: now + EmbeddingService.CACHE_TTL_MS,
    });
    return computed;
  }

  private async computeEmbedding(
    text: string,
    info: { provider: string; model: string; isSemanticModel: boolean }
  ): Promise<EmbeddingResult> {
    if (info.provider === 'gemini' && this.geminiApiKey) {
      const modelId = info.model.startsWith('models/') ? info.model : `models/${info.model}`;
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/${modelId}:embedContent?key=${encodeURIComponent(
          this.geminiApiKey
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            content: { parts: [{ text }] },
            outputDimensionality: EMBEDDING_DIMENSIONS,
          }),
        }
      );

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`Gemini embedding API failed (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as { embedding?: { values?: number[] } };
      const values = data.embedding?.values;
      if (!values || values.length !== EMBEDDING_DIMENSIONS) {
        throw new Error('Gemini embedding API returned unexpected vector dimensions.');
      }

      return {
        vector: normalizeVector(values),
        provider: 'gemini',
        model: info.model,
        isSemanticModel: true,
      };
    }

    if (info.provider === 'openai' && this.openaiApiKey) {
      const res = await fetch('https://api.openai.com/v1/embeddings', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.openaiApiKey}`,
        },
        body: JSON.stringify({
          model: info.model,
          input: text,
          dimensions: EMBEDDING_DIMENSIONS,
        }),
      });

      if (!res.ok) {
        const errText = await res.text().catch(() => '');
        throw new Error(`OpenAI embedding API failed (${res.status}): ${errText}`);
      }

      const data = (await res.json()) as { data?: Array<{ embedding?: number[] }> };
      const values = data.data?.[0]?.embedding;
      if (!values || values.length !== EMBEDDING_DIMENSIONS) {
        throw new Error('OpenAI embedding API returned unexpected vector dimensions.');
      }

      return {
        vector: normalizeVector(values),
        provider: 'openai',
        model: info.model,
        isSemanticModel: true,
      };
    }

    return {
      vector: generateDeterministicEmbedding(text),
      provider: 'local-deterministic-768',
      model: 'hashed-trigram-768',
      isSemanticModel: false,
    };
  }

  public async embedBatch(texts: string[]): Promise<EmbeddingResult[]> {
    return Promise.all(texts.map((t) => this.embedText(t)));
  }
}
