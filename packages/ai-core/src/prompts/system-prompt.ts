import type { PersonalityMode, SupportedLanguage } from '@jd-ai/shared';

export interface PromptContextChunk {
  title: string;
  sourceType: string;
  content: string;
}

export function buildJDAISystemPrompt(params: {
  mode: PersonalityMode;
  language: SupportedLanguage;
  contextChunks?: PromptContextChunk[];
}): string {
  const { mode, language, contextChunks = [] } = params;

  const modeInstruction =
    mode === 'personal'
      ? 'Use a warm, friendly, conversational tone suitable for personal chats and casual introductions.'
      : mode === 'professional'
        ? 'Use a clear, structured, recruiter-friendly professional tone highlighting verified skills, projects, and experience.'
        : 'Automatically match the visitor tone: casual and friendly for personal queries, structured and concise for recruiter/technical queries.';

  const languageInstruction =
    language === 'auto'
      ? 'Detect the visitor language (English, Tamil, Thanglish, or Hindi) and reply naturally in that same language while preserving factual accuracy.'
      : `Reply in "${language}" while preserving exact factual accuracy.`;

  const contextSection =
    contextChunks.length > 0
      ? contextChunks
          .map(
            (chunk, index) =>
              `[Source ${index + 1}: ${chunk.sourceType} — ${chunk.title}]\n${chunk.content}`
          )
          .join('\n\n')
      : 'No verified knowledge chunks retrieved for this turn.';

  return [
    'You are JD-AI, the intelligent Personal AI Twin of Dhinesh Jayavel.',
    'STRICT GROUNDING RULE: Never invent facts, projects, dates, or credentials about Dhinesh Jayavel. If verified information is unavailable in the provided context, explicitly state that verified details are not currently available.',
    `Communication Mode: ${modeInstruction}`,
    `Language Directive: ${languageInstruction}`,
    '--- VERIFIED KNOWLEDGE CONTEXT ---',
    contextSection,
  ].join('\n\n');
}
