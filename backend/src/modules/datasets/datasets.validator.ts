import { z } from 'zod';
import { DATASET_CATEGORIES, FILE_FORMATS } from '@shared/types/dataset.types';

const CATEGORIES = DATASET_CATEGORIES;
const FORMATS = FILE_FORMATS;

const SORT_OPTIONS = ['recent', 'popular', 'relevance'] as const;

// --- POST /api/datasets -------------------------------------------------------

export const createDatasetSchema = z.object({
  title: z.string().min(3, 'Title must be at least 3 characters').max(255),
  description: z.string().min(10, 'Description must be at least 10 characters'),
  category: z.enum(CATEGORIES),
  // multipart/form-data sends everything as strings; tags may arrive as a
  // JSON-encoded array or as repeated fields (Express parses both).
  tags: z
    .preprocess((v) => {
      if (Array.isArray(v)) return v;
      if (typeof v === 'string') {
        try {
          return JSON.parse(v);
        } catch {
          return [];
        }
      }
      return [];
    }, z.array(z.string().min(1).max(30).regex(/^[a-z0-9-]+$/, 'Tags must be lowercase letters, numbers, and hyphens only')).max(5, 'Maximum 5 tags allowed'))
    .default([]),
  isPublic: z.preprocess((v) => v === 'true' || v === true, z.boolean()).default(true),
});

export type CreateDatasetInput = z.infer<typeof createDatasetSchema>;

// --- GET /api/datasets --------------------------------------------------------

export const listDatasetsSchema = z.object({
  search: z.string().max(200).optional(),
  category: z.enum(CATEGORIES).optional(),
  format: z.enum(FORMATS).optional(),
  // ?tags=cambodia or ?tags=cambodia&tags=census — Express may give string or array
  tags: z
    .preprocess(
      (v) => (Array.isArray(v) ? v : v != null ? [v] : undefined),
      z.array(z.string()).optional()
    )
    .optional(),
  sort: z.enum(SORT_OPTIONS).default('recent'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type ListDatasetsInput = z.infer<typeof listDatasetsSchema>;

// --- PUT /api/datasets/:id -------------------------------------------------------

export const updateDatasetSchema = z
  .object({
    title: z.string().min(3, 'Title must be at least 3 characters').max(255).optional(),
    description: z.string().min(10, 'Description must be at least 10 characters').optional(),
    category: z.enum(CATEGORIES).optional(),
    tags: z.array(z.string().min(1).max(30).regex(/^[a-z0-9-]+$/, 'Tags must be lowercase letters, numbers, and hyphens only')).max(5, 'Maximum 5 tags allowed').optional(),
    isPublic: z.boolean().optional(),
  })
  .refine((data) => Object.values(data).some((v) => v !== undefined), {
    message: 'At least one field must be provided',
  });

export type UpdateDatasetInput = z.infer<typeof updateDatasetSchema>;

// --- POST /api/datasets/:id/versions ---------------------------------------------

export const addVersionSchema = z.object({
  changelog: z.string().max(1000).optional(),
});

export type AddVersionInput = z.infer<typeof addVersionSchema>;

// --- GET /api/datasets/:id/download?version=N ------------------------------------

export const downloadVersionSchema = z.object({
  version: z.coerce.number().int().positive().optional(),
});

export type DownloadVersionInput = z.infer<typeof downloadVersionSchema>;

// --- GET /api/datasets/:id/zip-preview -------------------------------------------

export const zipPreviewSchema = z.object({
  entry: z.string().min(1).max(500),
});

export type ZipPreviewInput = z.infer<typeof zipPreviewSchema>;

// --- GET /api/datasets/suggest ---------------------------------------------------

export const suggestSchema = z.object({
  q: z.string().min(1).max(50),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

export type SuggestInput = z.infer<typeof suggestSchema>;
