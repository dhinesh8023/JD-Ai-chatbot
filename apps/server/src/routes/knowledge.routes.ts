import { Router, type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  DOCUMENT_SOURCE_CATEGORIES,
  KNOWLEDGE_CATEGORIES,
  type DocumentSourceCategory,
  type KnowledgeCategory,
  type VerificationStatus,
} from '@jd-ai/shared';
import {
  optionalAdmin,
  requireAdmin,
  type AdminAuthenticatedRequest,
} from '../middleware/adminAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { validateBody } from '../middleware/validate.js';
import { paginateArray, parsePaginationQuery } from '../utils/pagination.js';
import { MAX_DOCUMENT_SIZE_BYTES } from '../services/document-pipeline.service.js';
import {
  createKnowledgeItem,
  deleteKnowledgeDocument,
  deleteKnowledgeItem,
  getKnowledgeDocumentDetails,
  getKnowledgeItemDetails,
  getKnowledgeOverviewStats,
  listKnowledgeDocuments,
  listKnowledgeItems,
  reprocessKnowledgeDocument,
  searchKnowledge,
  updateKnowledgeDocument,
  updateKnowledgeItem,
  uploadAndProcessDocument,
} from '../services/knowledge.service.js';

export const knowledgeRouter = Router();

knowledgeRouter.use(optionalAdmin);

function isAuthorizedAdmin(req: Request): boolean {
  return Boolean((req as AdminAuthenticatedRequest).admin);
}

const categoryIds = KNOWLEDGE_CATEGORIES.map((c) => c.id) as [
  KnowledgeCategory,
  ...KnowledgeCategory[],
];
const sourceCategoryIds = DOCUMENT_SOURCE_CATEGORIES.map((c) => c.id) as [
  DocumentSourceCategory,
  ...DocumentSourceCategory[],
];
const verificationEnum = z.enum(['verified', 'unverified', 'outdated', 'missing']);

const projectDetailsSchema = z
  .object({
    overview: z.string().trim().max(4000).optional(),
    problemStatement: z.string().trim().max(4000).optional(),
    mainObjective: z.string().trim().max(4000).optional(),
    realWorldUseCase: z.string().trim().max(4000).optional(),
    technologiesUsed: z.array(z.string().trim().max(100)).max(50).optional(),
    architecture: z.string().trim().max(4000).optional(),
    databaseDetails: z.string().trim().max(4000).optional(),
    mainFeatures: z.array(z.string().trim().max(500)).max(40).optional(),
    individualContributions: z.string().trim().max(4000).optional(),
    challengesAndSolutions: z.string().trim().max(4000).optional(),
    githubUrl: z.string().trim().max(500).optional(),
    liveUrl: z.string().trim().max(500).optional(),
    screenshotsOrDemoUrl: z.string().trim().max(500).optional(),
    developmentStatus: z
      .enum(['completed', 'in_progress', 'planned', 'pending_details'])
      .optional(),
  })
  .nullable()
  .optional();

const createItemSchema = z.object({
  title: z.string().trim().min(2, 'Title is required.').max(200),
  category: z.enum(categoryIds),
  content: z.string().trim().min(5, 'Content must be at least 5 characters.').max(50000),
  summary: z.string().trim().max(500).nullable().optional(),
  tags: z.array(z.string().trim().max(50)).max(20).optional().default([]),
  verificationStatus: verificationEnum.optional().default('unverified'),
  isPublic: z.boolean().optional().default(false),
  allowPublicOverride: z.boolean().optional().default(false),
  ragEnabled: z.boolean().optional().default(true),
  sourceUrl: z.string().trim().max(500).nullable().optional(),
  projectDetails: projectDetailsSchema,
});

const updateItemSchema = createItemSchema.partial();

const updateDocumentSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  sourceCategory: z.enum(sourceCategoryIds).optional(),
  category: z.enum(categoryIds).optional(),
  verificationStatus: verificationEnum.optional(),
  isPublic: z.boolean().optional(),
  allowPublicOverride: z.boolean().optional(),
  ragEnabled: z.boolean().optional(),
});

const searchSchema = z.object({
  query: z.string().trim().min(1, 'Search query is required.').max(1000),
  scope: z.enum(['public', 'admin']).optional().default('public'),
  category: z.enum(categoryIds).optional(),
  limit: z.coerce.number().int().min(1).max(20).optional().default(8),
});

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_SIZE_BYTES,
    files: 1,
  },
});

function handleSingleFileUpload(req: Request, res: Response, next: NextFunction) {
  upload.single('file')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      next(new AppError(err.message, 400, `UPLOAD_${err.code}`));
      return;
    }
    if (err) {
      next(err);
      return;
    }
    next();
  });
}

function parseBooleanFlag(value: unknown, fallback = false): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.toLowerCase() === 'true';
  return fallback;
}

knowledgeRouter.get('/categories', (_req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120');
  res.status(200).json({
    categories: KNOWLEDGE_CATEGORIES,
    documentSourceCategories: DOCUMENT_SOURCE_CATEGORIES,
    verificationStatuses: ['verified', 'unverified', 'outdated', 'missing'],
  });
});

knowledgeRouter.get('/stats', async (req, res, next) => {
  try {
    const stats = await getKnowledgeOverviewStats();
    if (!isAuthorizedAdmin(req)) {
      res.status(200).json({
        ...stats,
        privateItems: 0,
        unverifiedItems: 0,
        outdatedItems: 0,
        missingItems: 0,
      });
      return;
    }
    res.status(200).json(stats);
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.get('/items', async (req, res, next) => {
  try {
    const admin = isAuthorizedAdmin(req);
    const { category, verificationStatus, visibility, q } = req.query;
    if (!admin && visibility === 'private') {
      throw new AppError(
        'Administrator authentication required to access private knowledge.',
        401,
        'ADMIN_UNAUTHORIZED'
      );
    }
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
      100,
      250
    );
    const allItems = await listKnowledgeItems({
      category: typeof category === 'string' && category ? (category as KnowledgeCategory) : undefined,
      verificationStatus: admin
        ? typeof verificationStatus === 'string' && verificationStatus
          ? (verificationStatus as VerificationStatus)
          : undefined
        : 'verified',
      visibility: admin
        ? visibility === 'public' || visibility === 'private'
          ? visibility
          : 'all'
        : 'public',
      q: typeof q === 'string' ? q : undefined,
    });
    const paginated = paginateArray(allItems, page, limit);
    res.status(200).json({ items: paginated.items, pagination: paginated.pagination });
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.get('/items/:id', async (req, res, next) => {
  try {
    const details = await getKnowledgeItemDetails(String(req.params.id));
    if (
      !isAuthorizedAdmin(req) &&
      (!details.item.isPublic || details.item.verificationStatus !== 'verified')
    ) {
      throw new AppError('Knowledge item not found.', 404, 'KNOWLEDGE_ITEM_NOT_FOUND');
    }
    res.status(200).json(details);
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.post(
  '/items',
  requireAdmin,
  validateBody(createItemSchema),
  async (req, res, next) => {
    try {
      const item = await createKnowledgeItem(req.body);
      res.status(201).json({ item });
    } catch (err) {
      next(err);
    }
  }
);

knowledgeRouter.put(
  '/items/:id',
  requireAdmin,
  validateBody(updateItemSchema),
  async (req, res, next) => {
    try {
      const item = await updateKnowledgeItem(String(req.params.id), req.body);
      res.status(200).json({ item });
    } catch (err) {
      next(err);
    }
  }
);

knowledgeRouter.delete('/items/:id', requireAdmin, async (req, res, next) => {
  try {
    await deleteKnowledgeItem(String(req.params.id));
    res.status(200).json({ deleted: true, id: String(req.params.id) });
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.get('/documents', async (req, res, next) => {
  try {
    const admin = isAuthorizedAdmin(req);
    const { sourceCategory, status, q } = req.query;
    const { page, limit } = parsePaginationQuery(
      req.query as Record<string, unknown>,
      100,
      250
    );
    const rawDocuments = await listKnowledgeDocuments({
      sourceCategory:
        typeof sourceCategory === 'string' && sourceCategory
          ? (sourceCategory as DocumentSourceCategory)
          : undefined,
      status: typeof status === 'string' && status ? status : undefined,
      q: typeof q === 'string' ? q : undefined,
    });
    const visibleDocuments = admin
      ? rawDocuments
      : rawDocuments.filter((doc) => doc.isPublic && doc.verificationStatus === 'verified');
    const paginated = paginateArray(visibleDocuments, page, limit);
    res.status(200).json({ documents: paginated.items, pagination: paginated.pagination });
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.get('/documents/:id', async (req, res, next) => {
  try {
    const details = await getKnowledgeDocumentDetails(String(req.params.id));
    if (
      !isAuthorizedAdmin(req) &&
      (!details.document.isPublic || details.document.verificationStatus !== 'verified')
    ) {
      throw new AppError('Document not found.', 404, 'DOCUMENT_NOT_FOUND');
    }
    res.status(200).json(details);
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.post(
  '/documents',
  requireAdmin,
  handleSingleFileUpload,
  async (req, res, next) => {
    try {
      if (!req.file) {
        throw new AppError(
          'No document file provided. Send multipart/form-data with field "file".',
          400,
          'MISSING_FILE'
        );
      }

      const rawMeta = z
        .object({
          title: z.string().trim().max(200).optional(),
          sourceCategory: z.enum(sourceCategoryIds).optional().default('general'),
          category: z.enum(categoryIds).optional().default('personal_introduction'),
          verificationStatus: verificationEnum.optional().default('unverified'),
        })
        .safeParse(req.body);

      if (!rawMeta.success) {
        throw new AppError(
          'Invalid document metadata.',
          400,
          'VALIDATION_ERROR',
          rawMeta.error.flatten().fieldErrors
        );
      }

      const result = await uploadAndProcessDocument({
        file: req.file,
        title: rawMeta.data.title || req.file.originalname,
        sourceCategory: rawMeta.data.sourceCategory,
        category: rawMeta.data.category,
        verificationStatus: rawMeta.data.verificationStatus,
        isPublic: parseBooleanFlag(req.body?.isPublic, false),
        allowPublicOverride: parseBooleanFlag(req.body?.allowPublicOverride, false),
      });

      res.status(result.document.status === 'failed' ? 422 : 201).json(result);
    } catch (err) {
      next(err);
    }
  }
);

knowledgeRouter.patch(
  '/documents/:id',
  requireAdmin,
  validateBody(updateDocumentSchema),
  async (req, res, next) => {
    try {
      const document = await updateKnowledgeDocument(String(req.params.id), req.body);
      res.status(200).json({ document });
    } catch (err) {
      next(err);
    }
  }
);

knowledgeRouter.post(
  '/documents/:id/reprocess',
  requireAdmin,
  async (req, res, next) => {
    try {
      const result = await reprocessKnowledgeDocument(String(req.params.id));
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);

knowledgeRouter.delete('/documents/:id', requireAdmin, async (req, res, next) => {
  try {
    await deleteKnowledgeDocument(String(req.params.id));
    res.status(200).json({ deleted: true, id: String(req.params.id) });
  } catch (err) {
    next(err);
  }
});

knowledgeRouter.post(
  '/search',
  validateBody(searchSchema),
  async (req, res, next) => {
    try {
      const body = req.body as z.infer<typeof searchSchema>;
      if (body.scope === 'admin' && !isAuthorizedAdmin(req)) {
        throw new AppError(
          'Administrator authentication required for admin-scoped knowledge search.',
          401,
          'ADMIN_UNAUTHORIZED'
        );
      }
      const result = await searchKnowledge({
        ...body,
        scope: isAuthorizedAdmin(req) ? body.scope : 'public',
      });
      res.status(200).json(result);
    } catch (err) {
      next(err);
    }
  }
);
