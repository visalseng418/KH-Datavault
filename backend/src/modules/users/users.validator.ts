import { z } from 'zod';
import { DATASET_CATEGORIES, FILE_FORMATS } from '@shared/types/dataset.types';

const CATEGORIES = DATASET_CATEGORIES;
const SORT_OPTIONS = ['recent', 'downloads', 'upvotes'] as const;

const USERNAME_REGEX = /^[a-z0-9_-]+$/;

const usernameField = z
  .string()
  .min(3, 'Username must be at least 3 characters')
  .max(30, 'Username must be at most 30 characters')
  .regex(USERNAME_REGEX, 'Only lowercase letters, numbers, hyphens and underscores allowed');

export const checkUsernameSchema = z.object({
  username: usernameField,
});

export type CheckUsernameInput = z.infer<typeof checkUsernameSchema>;

export const getUserProfileSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  sort: z.enum(SORT_OPTIONS).default('recent'),
});

export type GetUserProfileInput = z.infer<typeof getUserProfileSchema>;

export const getMyDatasetsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(200).optional(),
  category: z.enum(CATEGORIES).optional(),
  format: z.enum(FILE_FORMATS).optional(),
  tag: z.string().min(1).max(50).optional(),
  isPublic: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
  sort: z.enum(SORT_OPTIONS).default('recent'),
});

export type GetMyDatasetsInput = z.infer<typeof getMyDatasetsSchema>;

export const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name cannot be empty').max(255).optional(),
  bio: z.string().max(500).nullable().optional(),
  username: usernameField.optional(),
  hasAgreedToTerms: z.boolean().optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export const getMyBookmarksSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().max(200).optional(),
  category: z.enum(CATEGORIES).optional(),
  format: z.enum(FILE_FORMATS).optional(),
  tag: z.string().min(1).max(50).optional(),
  sort: z.enum(SORT_OPTIONS).default('recent'),
});

export type GetMyBookmarksInput = z.infer<typeof getMyBookmarksSchema>;

export const getMyArchivedSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type GetMyArchivedInput = z.infer<typeof getMyArchivedSchema>;
