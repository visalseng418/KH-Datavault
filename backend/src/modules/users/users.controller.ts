import { Request, Response } from 'express';
import { getMyDatasets, getMyBookmarks, getMyArchivedDatasets, getPublicProfile, updateMyProfile, uploadAvatar, deleteMyAccount, checkUsernameAvailability } from '@modules/users/users.service';
import { getMyDatasetsSchema, getMyBookmarksSchema, getMyArchivedSchema, getUserProfileSchema, updateProfileSchema, checkUsernameSchema } from '@modules/users/users.validator';
import { ValidationError } from '@utils/errors';

export const checkUsernameHandler = async (req: Request, res: Response): Promise<void> => {
  const input = checkUsernameSchema.parse(req.query);
  const result = await checkUsernameAvailability(input);
  res.json(result);
};

export const getMyDatasetsHandler = async (req: Request, res: Response): Promise<void> => {
  const input = getMyDatasetsSchema.parse(req.query);
  const result = await getMyDatasets(req.user!.id, input);
  res.json(result);
};

export const getMyBookmarksHandler = async (req: Request, res: Response): Promise<void> => {
  const input = getMyBookmarksSchema.parse(req.query);
  const result = await getMyBookmarks(req.user!.id, input);
  res.json(result);
};

export const getMyArchivedDatasetsHandler = async (req: Request, res: Response): Promise<void> => {
  const input = getMyArchivedSchema.parse(req.query);
  const result = await getMyArchivedDatasets(req.user!.id, input);
  res.json(result);
};

export const getProfileHandler = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'public, max-age=120, stale-while-revalidate=60');
  const input = getUserProfileSchema.parse(req.query);
  const result = await getPublicProfile(req.params.id, input);
  res.json(result);
};

export const uploadAvatarHandler = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new ValidationError('An image file is required');
  const updated = await uploadAvatar(req.user!.id, req.file);
  res.json(updated);
};

export const updateProfileHandler = async (req: Request, res: Response): Promise<void> => {
  const input = updateProfileSchema.parse(req.body);
  const updated = await updateMyProfile(req.user!.id, input);
  res.json(updated);
};

export const deleteAccountHandler = async (req: Request, res: Response): Promise<void> => {
  await deleteMyAccount(req.user!.id);
  res.status(204).end();
};
