import type { ConcreteLanguage, LanguageOption, SupportedLanguage } from '@jd-ai/shared';

const THANGLISH_LEXICON = new Set([
  'oda',
  'pathi',
  'sollu',
  'sollunga',
  'solla',
  'enna',
  'epdi',
  'eppadi',
  'pannirukaaru',
  'pannirukaru',
  'pannaru',
  'pannanga',
  'pannirukanga',
  'panni',
  'panna',
  'iruku',
  'irukku',
  'iruka',
  'irukaaru',
  'irukanga',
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
  'kitta',
  'laam',
  'vachirukaaru',
  'padichirukaaru',
  'padippu',
  'velai',
  'vela',
  'enga',
  'eppo',
  'athu',
  'ithu',
  'avan',
  'avaru',
  'avar',
  'inga',
  'anga',
  'nalla',
  'romba',
  'konjam',
  'thanglish',
  'vanakkam',
]);

const HINDI_ROMAN_LEXICON = new Set([
  'kya',
  'kaise',
  'kaun',
  'batao',
  'bataiye',
  'baare',
  'bare',
  'mein',
  'ke',
  'ka',
  'ki',
  'unke',
  'unka',
  'unki',
  'bhai',
  'hai',
  'hain',
  'mera',
  'kaam',
  'padhai',
  'kahan',
  'namaste',
]);

const EXTRA_SCRIPT_MATCHERS: Array<{ code: string; regex: RegExp }> = [
  { code: 'te', regex: /[\u0C00-\u0C7F]/ }, // Telugu
  { code: 'ml', regex: /[\u0D00-\u0D7F]/ }, // Malayalam
  { code: 'kn', regex: /[\u0C80-\u0CFF]/ }, // Kannada
  { code: 'ar', regex: /[\u0600-\u06FF]/ }, // Arabic
];

const EXTRA_KEYWORD_MATCHERS: Array<{ code: string; words: string[] }> = [
  { code: 'es', words: ['hola', 'sobre', 'proyectos', 'habilidades', 'quien'] },
  { code: 'fr', words: ['bonjour', 'projets', 'competences', 'qui', 'parle'] },
  { code: 'de', words: ['hallo', 'projekte', 'fahigkeiten', 'uber', 'wer'] },
];

const CONCEPT_EXPANSIONS: Array<{ pattern: RegExp; englishConcepts: string }> = [
  // Tamil Unicode concepts
  { pattern: /தினேஷ்/g, englishConcepts: 'dhinesh' },
  { pattern: /பற்றி|யார்/g, englishConcepts: 'who is about introduction dhinesh' },
  { pattern: /திட்டங்கள்|ப்ராஜெக்ட்|செய்த/g, englishConcepts: 'projects built developed' },
  { pattern: /திறன்கள்|தொழில்நுட்பம்|டெக்னாலஜி/g, englishConcepts: 'technical skills technologies' },
  { pattern: /பயிற்சி|இன்டர்ன்ஷிப்|அனுபவம்/g, englishConcepts: 'internships experience' },
  { pattern: /கல்வி|படிப்பு|மதிப்பெண்/g, englishConcepts: 'academic background education cgpa' },
  { pattern: /லட்சியம்|இலக்கு|எதிர்காலம்/g, englishConcepts: 'career goals' },
  { pattern: /சாதனைகள்|சான்றிதழ்/g, englishConcepts: 'achievements certifications' },
  { pattern: /பொழுதுபோக்கு|விருப்பம்/g, englishConcepts: 'hobbies interests' },
  { pattern: /தொடர்பு|போர்ட்ஃபோலியோ/g, englishConcepts: 'portfolio social links contact' },

  // Thanglish concepts
  { pattern: /\b(yaaru|yaru)\b/gi, englishConcepts: 'who is introduction' },
  { pattern: /\b(oda|pathi)\b/gi, englishConcepts: 'about' },
  { pattern: /\b(pannirukaaru|pannirukaru|pannaru|pannanga|panni)\b/gi, englishConcepts: 'built developed projects' },
  { pattern: /\b(padippu|padichirukaaru|padicharu)\b/gi, englishConcepts: 'education academic background' },
  { pattern: /\b(velai|vela)\b/gi, englishConcepts: 'internship experience work' },
  { pattern: /\b(therinja|terinja)\b/gi, englishConcepts: 'skills technologies know' },
  { pattern: /\b(lakshiyam)\b/gi, englishConcepts: 'career goals' },

  // Hindi (Devanagari & Romanized) concepts
  { pattern: /दिनेश/g, englishConcepts: 'dhinesh' },
  { pattern: /परिचय|कौन|बारे/g, englishConcepts: 'who is about introduction' },
  { pattern: /प्रोजेक्ट|परियोजना/g, englishConcepts: 'projects' },
  { pattern: /कौशल|तकनीक/g, englishConcepts: 'technical skills technologies' },
  { pattern: /इंटर्नशिप|अनुभव/g, englishConcepts: 'internships experience' },
  { pattern: /शिक्षा|पढ़ाई/g, englishConcepts: 'academic education' },
  { pattern: /\b(kaun|baare|bare)\b/gi, englishConcepts: 'who is about introduction' },
  { pattern: /\b(kaam|anubhav)\b/gi, englishConcepts: 'internships experience' },
  { pattern: /\b(padhai|shiksha)\b/gi, englishConcepts: 'academic education' },
  { pattern: /\b(takneek|kaushal)\b/gi, englishConcepts: 'technical skills technologies' },
  { pattern: /\b(lakshya)\b/gi, englishConcepts: 'career goals' },
];

export interface LanguageDetectionResult {
  detectedLanguage: ConcreteLanguage;
  languageSource: 'manual' | 'detected' | 'preserved_followup';
  isMixedLanguage: boolean;
}

export function parseExtraLanguagesEnv(raw: string): LanguageOption[] {
  if (!raw.trim()) return [];
  try {
    if (raw.trim().startsWith('[')) {
      const parsed = JSON.parse(raw) as Array<{
        id: string;
        label: string;
        nativeLabel?: string;
      }>;
      return parsed
        .filter((x) => x.id && x.label)
        .map((x) => ({
          id: x.id.trim().toLowerCase(),
          label: x.label.trim(),
          nativeLabel: x.nativeLabel?.trim(),
          isBuiltIn: false,
        }));
    }
  } catch {
    // fallback to comma-separated format
  }

  return raw
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [code, label] = entry.split(':').map((s) => s.trim());
      return {
        id: (code || '').toLowerCase(),
        label: label || (code || '').toUpperCase(),
        isBuiltIn: false,
      };
    })
    .filter((item) => Boolean(item.id));
}

export function detectMultilingualLanguage(params: {
  text: string;
  requestedLanguage?: SupportedLanguage;
  previousLanguage?: ConcreteLanguage | null;
  extraLanguages?: LanguageOption[];
}): LanguageDetectionResult {
  const {
    text,
    requestedLanguage = 'auto',
    previousLanguage = null,
    extraLanguages = [],
  } = params;

  const hasTamilScript = /[\u0B80-\u0BFF]/.test(text);
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const hasLatin = /[a-zA-Z]/.test(text);

  const latinWords = text.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const thanglishHits = latinWords.filter((w) => THANGLISH_LEXICON.has(w)).length;
  const hindiRomanHits = latinWords.filter((w) => HINDI_ROMAN_LEXICON.has(w)).length;

  const isMixedLanguage =
    (hasTamilScript && hasLatin) ||
    (hasDevanagari && hasLatin) ||
    (thanglishHits >= 1 && latinWords.length > thanglishHits);

  if (requestedLanguage !== 'auto') {
    return {
      detectedLanguage: requestedLanguage,
      languageSource: 'manual',
      isMixedLanguage,
    };
  }

  if (hasTamilScript) {
    return {
      detectedLanguage: 'ta',
      languageSource: 'detected',
      isMixedLanguage,
    };
  }

  if (hasDevanagari) {
    return {
      detectedLanguage: 'hi',
      languageSource: 'detected',
      isMixedLanguage,
    };
  }

  // Check configured extra script matchers (Telugu, Malayalam, Kannada, etc.)
  const enabledExtraIds = new Set(extraLanguages.map((l) => l.id));
  for (const matcher of EXTRA_SCRIPT_MATCHERS) {
    if (enabledExtraIds.has(matcher.code) && matcher.regex.test(text)) {
      return {
        detectedLanguage: matcher.code,
        languageSource: 'detected',
        isMixedLanguage: hasLatin,
      };
    }
  }

  if (thanglishHits >= 1) {
    return {
      detectedLanguage: 'thanglish',
      languageSource: 'detected',
      isMixedLanguage: true,
    };
  }

  if (hindiRomanHits >= 2) {
    return {
      detectedLanguage: 'hi',
      languageSource: 'detected',
      isMixedLanguage: true,
    };
  }

  for (const kw of EXTRA_KEYWORD_MATCHERS) {
    if (
      enabledExtraIds.has(kw.code) &&
      latinWords.some((w) => kw.words.includes(w))
    ) {
      return {
        detectedLanguage: kw.code,
        languageSource: 'detected',
        isMixedLanguage: false,
      };
    }
  }

  // Ambiguous short follow-up: preserve previous conversation language if non-English!
  const isAmbiguousFollowUp =
    latinWords.length <= 4 &&
    /\b(more|that|it|this|details|explain|elaborate|continue|next|else|why|how|ok)\b/i.test(
      text
    );

  if (previousLanguage && previousLanguage !== 'en' && isAmbiguousFollowUp) {
    return {
      detectedLanguage: previousLanguage,
      languageSource: 'preserved_followup',
      isMixedLanguage: false,
    };
  }

  return {
    detectedLanguage: 'en',
    languageSource: 'detected',
    isMixedLanguage: false,
  };
}

/**
 * Expands Tamil, Thanglish, and Hindi concepts into English semantic anchors
 * so cross-lingual questions retrieve identical verified English knowledge chunks.
 */
export function expandMultilingualQuery(text: string): string {
  const expansions: string[] = [];
  for (const rule of CONCEPT_EXPANSIONS) {
    if (rule.pattern.test(text)) {
      expansions.push(rule.englishConcepts);
    }
    rule.pattern.lastIndex = 0;
  }

  if (expansions.length === 0) return text;
  const uniqueTokens = Array.from(new Set(expansions.join(' ').split(/\s+/))).join(' ');
  return `${text} ${uniqueTokens}`;
}

export function buildLanguageStyleDirective(params: {
  targetLanguage: ConcreteLanguage;
  isMixedLanguage: boolean;
  extraLanguages?: LanguageOption[];
}): string {
  const { targetLanguage, isMixedLanguage, extraLanguages = [] } = params;

  const preservationRule =
    'FACTUAL & TECHNICAL PRESERVATION RULE: Never translate or alter technical terms (React, TypeScript, Node.js, Express, Supabase, pgvector, RAG, AI, APIs), project names, company names, academic degrees, CGPA/grades, dates, or achievements.';

  if (targetLanguage === 'ta') {
    return [
      'LANGUAGE DIRECTIVE (Tamil — தமிழ்): Reply in natural, clear, respectful Tamil script.',
      'Avoid stiff word-for-word machine translation. Keep technical stack names, frameworks, project titles, and Dhinesh Jayavel proper nouns in English script inside natural Tamil sentences.',
      preservationRule,
    ].join(' ');
  }

  if (targetLanguage === 'thanglish') {
    return [
      'LANGUAGE DIRECTIVE (Thanglish — Conversational Tamil in English script): Reply in warm, natural conversational Tamil written in English letters (e.g., "Dhinesh oru AI & Full-Stack developer...", "...use pannirukaaru").',
      'Do NOT sound robotic or overly formal, and preserve all technical terms in clean English.',
      preservationRule,
    ].join(' ');
  }

  if (targetLanguage === 'hi') {
    return [
      'LANGUAGE DIRECTIVE (Hindi): Reply in natural, clear Hindi (Devanagari script when appropriate, or natural conversational Hindi matching the visitor). Keep technical stack names, project titles, and dates accurate and untranslated.',
      preservationRule,
    ].join(' ');
  }

  if (targetLanguage !== 'en') {
    const custom = extraLanguages.find((l) => l.id === targetLanguage);
    const label = custom ? `${custom.label}${custom.nativeLabel ? ` (${custom.nativeLabel})` : ''}` : targetLanguage;
    return [
      `LANGUAGE DIRECTIVE (${label}): Reply naturally in ${label} while preserving all verified facts, technical terminology, project names, and dates accurately.`,
      preservationRule,
    ].join(' ');
  }

  return [
    `LANGUAGE DIRECTIVE (English${isMixedLanguage ? ' — Mixed Input' : ''}): Reply in clear, natural English.`,
    preservationRule,
  ].join(' ');
}
