import { Request, Response } from 'express';
import { uploadDataset } from '@modules/datasets/datasets.service';
import { createDatasetSchema } from '@modules/datasets/datasets.validator';
import { ValidationError } from '@utils/errors';

export const createDataset = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new ValidationError('A dataset file is required');

  const input = createDatasetSchema.parse(req.body);
  const dataset = await uploadDataset(req.user!.id, req.file, input);

  res.status(201).json(dataset);
};
