import crypto from 'node:crypto';
import path from 'node:path';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import {
  EmbeddingService,
  chunkDocumentText,
  cleanDocumentText,
} from '@jd-ai/ai-core';
import type {
  DocumentSourceCategory,
  KnowledgeCategory,
  PipelineStepTrace,
  SupportedDocumentFormat,
  VerificationStatus,
} from '@jd-ai/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';
import {
  getKnowledgeStore,
  type StoredChunk,
  type StoredDocumentFull,
} from './knowledge-store.js';

export const MAX_DOCUMENT_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

const EXTENSION_TO_FORMAT: Record<string, SupportedDocumentFormat> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.txt': 'txt',
  '.md': 'md',
  '.markdown': 'md',
  '.json': 'json',
};

const ALLOWED_MIMES: Record<SupportedDocumentFormat, string[]> = {
  pdf: ['application/pdf'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream',
  ],
  txt: ['text/plain', 'application/octet-stream'],
  md: ['text/markdown', 'text/plain', 'application/octet-stream'],
  json: ['application/json', 'text/plain', 'application/octet-stream'],
};

export function createEmbeddingService(): EmbeddingService {
  return new EmbeddingService({
    preferredProvider: env.EMBEDDING_PROVIDER,
    geminiApiKey: env.GEMINI_API_KEY,
    openaiApiKey: env.OPENAI_API_KEY,
    model: env.EMBEDDING_MODEL,
  });
}

function addTrace(
  steps: PipelineStepTrace[],
  step: string,
  status: PipelineStepTrace['status'],
  detail: string
) {
  steps.push({
    step,
    status,
    detail,
    timestamp: new Date().toISOString(),
  });
}

export function validateUploadedDocument(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): SupportedDocumentFormat {
  if (!file || !file.buffer || file.size === 0) {
    throw new AppError('Uploaded file is empty.', 400, 'EMPTY_FILE');
  }

  if (file.size > MAX_DOCUMENT_SIZE_BYTES) {
    throw new AppError(
      `File exceeds maximum allowed size of ${MAX_DOCUMENT_SIZE_BYTES / (1024 * 1024)} MB.`,
      400,
      'FILE_TOO_LARGE'
    );
  }

  const baseName = path.basename(file.originalname);
  if (
    !baseName ||
    baseName !== file.originalname.replace(/^.*[/\\]/, '') ||
    file.originalname.includes('..') ||
    file.originalname.includes('\0')
  ) {
    throw new AppError(
      'Invalid or unsafe document filename.',
      400,
      'UNSAFE_FILENAME'
    );
  }

  const ext = path.extname(baseName).toLowerCase();
  const format = EXTENSION_TO_FORMAT[ext];
  if (!format) {
    throw new AppError(
      `Unsupported file format "${ext}". Supported formats: .pdf, .docx, .txt, .md, .json.`,
      400,
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  const allowedMimes = ALLOWED_MIMES[format];
  if (file.mimetype && !allowedMimes.includes(file.mimetype)) {
    throw new AppError(
      `Invalid MIME type "${file.mimetype}" for ${format.toUpperCase()} document.`,
      400,
      'INVALID_MIME_TYPE'
    );
  }

  // Magic byte verification for binary containers & disguised executable rejection for text formats
  if (format === 'pdf') {
    const header = file.buffer.subarray(0, 5).toString('ascii');
    if (header !== '%PDF-') {
      throw new AppError(
        'File signature does not match a valid PDF document.',
        400,
        'INVALID_PDF_SIGNATURE'
      );
    }
  } else if (format === 'docx') {
    const sig = file.buffer.subarray(0, 2).toString('ascii');
    if (sig !== 'PK') {
      throw new AppError(
        'File signature does not match a valid DOCX archive.',
        400,
        'INVALID_DOCX_SIGNATURE'
      );
    }
  } else {
    // Disallow NUL bytes, Windows PE/MZ executables, or Linux ELF binaries disguised as text/markdown/JSON
    const hasNulByte = file.buffer.includes(0);
    const sig2 = file.buffer.subarray(0, 2).toString('ascii');
    const sig4 = file.buffer.subarray(0, 4).toString('binary');
    if (hasNulByte || sig2 === 'MZ' || sig4 === '\x7fELF') {
      throw new AppError(
        `Binary or executable content is not allowed in ${format.toUpperCase()} documents.`,
        400,
        'SUSPICIOUS_BINARY_CONTENT'
      );
    }
    if (format === 'json') {
      try {
        JSON.parse(file.buffer.toString('utf8'));
      } catch {
        throw new AppError(
          'Uploaded JSON document contains invalid JSON syntax.',
          400,
          'INVALID_JSON_DOCUMENT'
        );
      }
    }
  }

  return format;
}

export async function extractTextFromDocument(
  buffer: Buffer,
  format: SupportedDocumentFormat
): Promise<string> {
  if (format === 'pdf') {
    const parser = new PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      return result.text ?? '';
    } finally {
      await parser.destroy().catch(() => undefined);
    }
  }

  if (format === 'docx') {
    const result = await mammoth.extractRawText({ buffer });
    return result.value ?? '';
  }

  const raw = buffer.toString('utf8');
  if (format === 'json') {
    try {
      const parsed = JSON.parse(raw);
      return JSON.stringify(parsed, null, 2);
    } catch {
      return raw;
    }
  }
  return raw;
}

export async function runDocumentProcessingPipeline(params: {
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  };
  title: string;
  sourceCategory: DocumentSourceCategory;
  category: KnowledgeCategory;
  verificationStatus: VerificationStatus;
  isPublic: boolean;
  allowPublicOverride?: boolean;
}): Promise<{ document: StoredDocumentFull; chunks: StoredChunk[] }> {
  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();
  const steps: PipelineStepTrace[] = [];
  const now = new Date().toISOString();
  const docId = crypto.randomUUID();

  // Step 1: File upload received
  addTrace(
    steps,
    '1. File Upload',
    'completed',
    `Received "${params.file.originalname}" (${params.file.size} bytes).`
  );

  // Step 2: File type and size validation
  const format = validateUploadedDocument(params.file);
  addTrace(
    steps,
    '2. Type & Size Validation',
    'completed',
    `Validated ${format.toUpperCase()} signature and size limit.`
  );

  const sanitizedName = params.file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
  const storagePath = `${params.sourceCategory}/${docId}-${sanitizedName}`;

  // Step 3: Secure Storage upload
  await store.saveBinaryFile(storagePath, params.file.buffer, params.file.mimetype);
  addTrace(
    steps,
    '3. Secure Storage Upload',
    'completed',
    `Stored securely via ${store.backendName} at "${storagePath}".`
  );

  let docRecord: StoredDocumentFull = {
    id: docId,
    title: params.title.trim() || params.file.originalname,
    fileName: params.file.originalname,
    fileType: format,
    storagePath,
    fileSizeBytes: params.file.size,
    sourceCategory: params.sourceCategory,
    category: params.category,
    status: 'processing',
    chunkCount: 0,
    errorMessage: null,
    verificationStatus: params.verificationStatus,
    isPublic: params.isPublic,
    allowPublicOverride: Boolean(params.allowPublicOverride),
    ragEnabled: true,
    extractedPreview: null,
    extractedText: null,
    cleanedText: null,
    pipelineSteps: steps,
    indexedAt: null,
    createdAt: now,
    updatedAt: now,
  };

  await store.upsertDocument(docRecord);

  try {
    // Step 4: Text extraction
    const extracted = await extractTextFromDocument(params.file.buffer, format);
    addTrace(
      steps,
      '4. Text Extraction',
      'completed',
      `Extracted ${extracted.length} characters from ${format.toUpperCase()}.`
    );

    // Step 5: Text cleaning
    const cleaned = cleanDocumentText(extracted);
    if (!cleaned) {
      throw new Error(
        'No readable text could be extracted from this document (e.g., scanned image PDF or empty file).'
      );
    }
    addTrace(
      steps,
      '5. Text Cleaning',
      'completed',
      `Cleaned and normalized text (${cleaned.length} chars).`
    );

    // Step 6: Chunk generation
    const textChunks = chunkDocumentText(cleaned, { maxChars: 650, overlapChars: 100 });
    if (textChunks.length === 0) {
      throw new Error('Chunk generation produced 0 chunks.');
    }
    addTrace(
      steps,
      '6. Chunk Generation',
      'completed',
      `Generated ${textChunks.length} overlapping semantic chunks.`
    );

    // Step 7: Metadata assignment
    const baseMetadata = {
      documentId: docId,
      documentTitle: docRecord.title,
      fileName: docRecord.fileName,
      fileType: docRecord.fileType,
      sourceCategory: docRecord.sourceCategory,
      category: docRecord.category,
      totalChunks: textChunks.length,
    };
    addTrace(
      steps,
      '7. Metadata Assignment',
      'completed',
      `Assigned source document reference and category "${docRecord.category}" to ${textChunks.length} chunks.`
    );

    // Step 8: Embedding generation
    const embeddings = await embeddingService.embedBatch(
      textChunks.map((c) => `${docRecord.title}\n${c.content}`)
    );
    const providerLabel = embeddings[0]?.provider ?? 'unknown';
    addTrace(
      steps,
      '8. Embedding Generation',
      'completed',
      `Generated ${embeddings.length} 768-dim vectors via "${providerLabel}".`
    );

    // Step 9: Vector storage (pgvector / local store)
    const timestamp = new Date().toISOString();
    const storedChunks: StoredChunk[] = textChunks.map((chunk, i) => ({
      id: crypto.randomUUID(),
      sourceType: 'document',
      knowledgeItemId: null,
      documentId: docId,
      chunkIndex: chunk.index,
      title: docRecord.title,
      category: docRecord.category,
      content: chunk.content,
      tokenEstimate: chunk.tokenEstimate,
      verificationStatus: docRecord.verificationStatus,
      isPublic: docRecord.isPublic,
      allowPublicOverride: docRecord.allowPublicOverride,
      ragEnabled: docRecord.ragEnabled,
      embeddingProvider: embeddings[i]!.provider,
      embedding: embeddings[i]!.vector,
      metadata: {
        ...baseMetadata,
        chunkIndex: chunk.index,
        charCount: chunk.charCount,
        wordCount: chunk.wordCount,
      },
      createdAt: timestamp,
      updatedAt: timestamp,
    }));

    await store.replaceChunksForSource(
      { sourceType: 'document', sourceId: docId },
      storedChunks
    );
    addTrace(
      steps,
      '9. Vector Storage',
      'completed',
      `Persisted ${storedChunks.length} vectors in ${store.backendName}.`
    );

    // Step 10: Processing status tracking
    const finishedAt = new Date().toISOString();
    addTrace(
      steps,
      '10. Processing Status Tracking',
      'completed',
      'Marked document as indexed and synchronized.'
    );

    docRecord = await store.upsertDocument({
      ...docRecord,
      status: 'indexed',
      chunkCount: storedChunks.length,
      extractedPreview: cleaned.slice(0, 500),
      extractedText: extracted,
      cleanedText: cleaned,
      pipelineSteps: steps,
      indexedAt: finishedAt,
      updatedAt: finishedAt,
    });

    return { document: docRecord, chunks: storedChunks };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Document processing failed.';
    addTrace(steps, 'Pipeline Error', 'failed', message);
    docRecord = await store.upsertDocument({
      ...docRecord,
      status: 'failed',
      errorMessage: message,
      pipelineSteps: steps,
      updatedAt: new Date().toISOString(),
    });
    return { document: docRecord, chunks: [] };
  }
}

export async function reprocessStoredDocument(doc: StoredDocumentFull): Promise<{
  document: StoredDocumentFull;
  chunks: StoredChunk[];
}> {
  const store = getKnowledgeStore();
  const embeddingService = createEmbeddingService();
  const steps: PipelineStepTrace[] = [...doc.pipelineSteps];

  const sourceText = doc.cleanedText ?? doc.extractedText ?? '';
  const cleaned = cleanDocumentText(sourceText);
  if (!cleaned) {
    throw new AppError(
      'Document has no stored text available to reprocess.',
      400,
      'NO_TEXT_TO_REPROCESS'
    );
  }

  const textChunks = chunkDocumentText(cleaned, { maxChars: 650, overlapChars: 100 });
  const embeddings = await embeddingService.embedBatch(
    textChunks.map((c) => `${doc.title}\n${c.content}`)
  );
  const now = new Date().toISOString();

  const storedChunks: StoredChunk[] = textChunks.map((chunk, i) => ({
    id: crypto.randomUUID(),
    sourceType: 'document',
    knowledgeItemId: null,
    documentId: doc.id,
    chunkIndex: chunk.index,
    title: doc.title,
    category: doc.category,
    content: chunk.content,
    tokenEstimate: chunk.tokenEstimate,
    verificationStatus: doc.verificationStatus,
    isPublic: doc.isPublic,
    allowPublicOverride: doc.allowPublicOverride,
    ragEnabled: doc.ragEnabled,
    embeddingProvider: embeddings[i]!.provider,
    embedding: embeddings[i]!.vector,
    metadata: {
      documentId: doc.id,
      documentTitle: doc.title,
      fileName: doc.fileName,
      fileType: doc.fileType,
      sourceCategory: doc.sourceCategory,
      category: doc.category,
      chunkIndex: chunk.index,
      totalChunks: textChunks.length,
      charCount: chunk.charCount,
      wordCount: chunk.wordCount,
    },
    createdAt: now,
    updatedAt: now,
  }));

  await store.replaceChunksForSource(
    { sourceType: 'document', sourceId: doc.id },
    storedChunks
  );

  addTrace(
    steps,
    'Reprocess & Vector Sync',
    'completed',
    `Regenerated ${storedChunks.length} chunks and embeddings.`
  );

  const updated = await store.upsertDocument({
    ...doc,
    status: 'indexed',
    chunkCount: storedChunks.length,
    errorMessage: null,
    cleanedText: cleaned,
    extractedPreview: cleaned.slice(0, 500),
    pipelineSteps: steps,
    indexedAt: now,
    updatedAt: now,
  });

  return { document: updated, chunks: storedChunks };
}
