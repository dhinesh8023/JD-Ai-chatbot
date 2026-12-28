export interface TextChunk {
  index: number;
  content: string;
  tokenEstimate: number;
  charCount: number;
  wordCount: number;
}

export interface ChunkOptions {
  maxChars?: number;
  overlapChars?: number;
}

/**
 * Normalizes line endings, strips null bytes & non-printable control characters,
 * and collapses excessive whitespace while preserving paragraph boundaries.
 */
export function cleanDocumentText(raw: string): string {
  return raw
    .replace(/\u0000/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\f\v]+/g, ' ')
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '')
    .replace(/[ ]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function estimateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function countWords(text: string): number {
  const trimmed = text.trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).length;
}

/**
 * Splits cleaned text into paragraph/sentence-aware overlapping chunks.
 */
export function chunkDocumentText(
  cleanedText: string,
  options: ChunkOptions = {}
): TextChunk[] {
  const maxChars = Math.max(120, options.maxChars ?? 650);
  const overlapChars = Math.min(Math.floor(maxChars / 2), options.overlapChars ?? 100);
  const text = cleanDocumentText(cleanedText);

  if (!text) {
    return [];
  }

  const paragraphs = text.split(/\n{2,}/).filter(Boolean);
  const chunks: string[] = [];
  let current = '';

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed) {
      chunks.push(trimmed);
    }
  };

  for (const para of paragraphs) {
    if (para.length > maxChars) {
      // Flush current buffer first
      if (current.trim()) {
        pushCurrent();
        current = '';
      }

      // Split oversized paragraph by sentence boundaries or hard slice
      const sentences = para.split(/(?<=[.!?])\s+/);
      let sentenceBuf = '';
      for (const sentence of sentences) {
        if (sentence.length > maxChars) {
          if (sentenceBuf.trim()) {
            chunks.push(sentenceBuf.trim());
            sentenceBuf = '';
          }
          for (let i = 0; i < sentence.length; i += maxChars - overlapChars) {
            chunks.push(sentence.slice(i, i + maxChars).trim());
          }
          continue;
        }
        if ((sentenceBuf + ' ' + sentence).trim().length <= maxChars) {
          sentenceBuf = (sentenceBuf ? `${sentenceBuf} ` : '') + sentence;
        } else {
          if (sentenceBuf.trim()) chunks.push(sentenceBuf.trim());
          const tail = sentenceBuf.slice(-overlapChars).trim();
          sentenceBuf = tail ? `${tail} ${sentence}` : sentence;
        }
      }
      if (sentenceBuf.trim()) {
        current = sentenceBuf.trim();
      }
      continue;
    }

    const candidate = current ? `${current}\n\n${para}` : para;
    if (candidate.length <= maxChars) {
      current = candidate;
    } else {
      pushCurrent();
      const tail = current.slice(-overlapChars).trim();
      current = tail && `${tail}\n\n${para}`.length <= maxChars ? `${tail}\n\n${para}` : para;
    }
  }

  pushCurrent();

  return chunks.map((content, index) => ({
    index,
    content,
    tokenEstimate: estimateTokens(content),
    charCount: content.length,
    wordCount: countWords(content),
  }));
}
