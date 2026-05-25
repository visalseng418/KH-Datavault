import { z } from 'zod';

export const getUserProfileSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type GetUserProfileInput = z.infer<typeof getUserProfileSchema>;

export const getMyDatasetsSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type GetMyDatasetsInput = z.infer<typeof getMyDatasetsSchema>;

export const updateProfileSchema = z.object({
  name: z.string().min(1, 'Name cannot be empty').max(255).optional(),
  // null = clear bio; undefined = leave unchanged
  bio: z.string().max(500).nullable().optional(),
});

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
