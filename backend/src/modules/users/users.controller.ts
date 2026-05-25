import { Request, Response } from 'express';
import { getMyDatasets, getPublicProfile, updateMyProfile, uploadAvatar, deleteMyAccount } from '@modules/users/users.service';
import { getMyDatasetsSchema, getUserProfileSchema, updateProfileSchema } from '@modules/users/users.validator';
import { ValidationError } from '@utils/errors';

export const getMyDatasetsHandler = async (req: Request, res: Response): Promise<void> => {
  const input = getMyDatasetsSchema.parse(req.query);
  const result = await getMyDatasets(req.user!.id, input);
  res.json(result);
};

export const getProfileHandler = async (req: Request, res: Response): Promise<void> => {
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
