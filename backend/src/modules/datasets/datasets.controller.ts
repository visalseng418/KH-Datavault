import { Request, Response } from 'express';
import {
  uploadDataset,
  listDatasets,
  getDatasetDetail,
  getDatasetStats,
  deleteDataset,
  downloadDataset,
  toggleUpvote,
} from '@modules/datasets/datasets.service';
import { createDatasetSchema, listDatasetsSchema } from '@modules/datasets/datasets.validator';
import { ValidationError } from '@utils/errors';

export const createDataset = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new ValidationError('A dataset file is required');

  const input = createDatasetSchema.parse(req.body);
  const dataset = await uploadDataset(req.user!.id, req.file, input);

  res.status(201).json(dataset);
};

export const getStatsHandler = async (_req: Request, res: Response): Promise<void> => {
  const stats = await getDatasetStats();
  res.json(stats);
};

export const listDatasetsHandler = async (req: Request, res: Response): Promise<void> => {
  const input = listDatasetsSchema.parse(req.query);
  const result = await listDatasets(input, req.user?.id);
  res.json(result);
};

export const getDatasetDetailHandler = async (req: Request, res: Response): Promise<void> => {
  const detail = await getDatasetDetail(req.params.slug, req.user?.id);
  res.json(detail);
};

export const upvoteDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await toggleUpvote(req.params.id, req.user!.id);
  res.json(result);
};

export const deleteDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  await deleteDataset(req.params.id, req.user!.id);
  res.status(204).send();
};

export const downloadDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user?.id;
  const ip =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ??
    req.ip ??
    'unknown';
  const result = await downloadDataset(req.params.id, userId, ip);
  res.json(result);
};
