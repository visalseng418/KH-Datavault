import { z } from 'zod';

const CATEGORIES = [
  'economics',
  'health',
  'education',
  'environment',
  'population',
  'infrastructure',
  'agriculture',
  'other',
] as const;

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
    }, z.array(z.string().min(1).max(50)).max(10))
    .default([]),
  isPublic: z
    .preprocess((v) => v === 'true' || v === true, z.boolean())
    .default(true),
});

export type CreateDatasetInput = z.infer<typeof createDatasetSchema>;
