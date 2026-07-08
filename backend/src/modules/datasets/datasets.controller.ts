import { Request, Response } from 'express';
import {
  uploadDataset,
  listDatasets,
  getDatasetDetail,
  getDatasetStats,
  deleteDataset,
  downloadDataset,
  toggleUpvote,
  toggleBookmark,
  updateDataset,
  archiveDataset,
  unarchiveDataset,
  addDatasetVersion,
  getDatasetVersionList,
  uploadDescriptionImage,
  deleteDescriptionImage,
  getPopularTags,
  getPopularCategories,
  getTopContributors,
  getSuggestions,
  getZipEntries,
  getZipEntryPreview,
} from '@modules/datasets/datasets.service';
import { ValidationError } from '@utils/errors';
import {
  createDatasetSchema,
  listDatasetsSchema,
  updateDatasetSchema,
  addVersionSchema,
  downloadVersionSchema,
  suggestSchema,
  zipPreviewSchema,
} from '@modules/datasets/datasets.validator';

export const createDataset = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new ValidationError('A dataset file is required');
  const input = createDatasetSchema.parse(req.body);
  const dataset = await uploadDataset(req.user!.id, req.file, input);
  res.status(201).json(dataset);
};

const PUBLIC_CACHE = 'public, max-age=120, stale-while-revalidate=60';

export const getStatsHandler = async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const stats = await getDatasetStats();
  res.json(stats);
};

export const listDatasetsHandler = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const input = listDatasetsSchema.parse(req.query);
  const result = await listDatasets(input, req.user?.id);
  res.json(result);
};

export const getDatasetDetailHandler = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const detail = await getDatasetDetail(req.params.slug, req.user?.id);
  res.json(detail);
};

export const upvoteDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await toggleUpvote(req.params.id, req.user!.id);
  res.json(result);
};

export const bookmarkDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await toggleBookmark(req.params.id, req.user!.id);
  res.json(result);
};

export const updateDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const input = updateDatasetSchema.parse(req.body);
  const dataset = await updateDataset(req.params.id, req.user!.id, input);
  res.json(dataset);
};

export const deleteDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  await deleteDataset(req.params.id, req.user!.id);
  res.status(204).send();
};

export const archiveDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await archiveDataset(req.params.id, req.user!.id);
  res.json(result);
};

export const unarchiveDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await unarchiveDataset(req.params.id, req.user!.id);
  res.json(result);
};

export const addDatasetVersionHandler = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new ValidationError('A file is required');
  const input = addVersionSchema.parse(req.body);
  const version = await addDatasetVersion(req.params.id, req.user!.id, req.file, input);
  res.status(201).json(version);
};

export const getDatasetVersionsHandler = async (req: Request, res: Response): Promise<void> => {
  const versions = await getDatasetVersionList(req.params.id);
  res.json(versions);
};

export const getPopularTagsHandler = async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const result = await getPopularTags();
  res.json(result);
};

export const getPopularCategoriesHandler = async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const result = await getPopularCategories();
  res.json(result);
};

export const getTopContributorsHandler = async (_req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', PUBLIC_CACHE);
  const result = await getTopContributors();
  res.json(result);
};

export const getSuggestionsHandler = async (req: Request, res: Response): Promise<void> => {
  res.setHeader('Cache-Control', 'public, max-age=60');
  const { q, limit } = suggestSchema.parse(req.query);
  res.json({ suggestions: getSuggestions(q, limit) });
};

export const uploadDescriptionImageHandler = async (req: Request, res: Response): Promise<void> => {
  if (!req.file) throw new Error('No image file received');
  const result = await uploadDescriptionImage(req.params.id, req.user!.id, req.file);
  res.status(201).json(result);
};

export const deleteDescriptionImageHandler = async (req: Request, res: Response): Promise<void> => {
  const { key } = req.body as { key?: string };
  if (!key || typeof key !== 'string') throw new ValidationError('Image key is required');
  await deleteDescriptionImage(req.params.id, req.user!.id, key);
  res.status(204).end();
};

export const getZipEntriesHandler = async (req: Request, res: Response): Promise<void> => {
  const result = await getZipEntries(req.params.id, req.user?.id);
  res.json(result);
};

export const getZipEntryPreviewHandler = async (req: Request, res: Response): Promise<void> => {
  const { entry } = zipPreviewSchema.parse(req.query);
  const result = await getZipEntryPreview(req.params.id, entry, req.user?.id);
  res.json(result);
};

export const downloadDatasetHandler = async (req: Request, res: Response): Promise<void> => {
  const userId = req.user?.id;
  const ip =
    (req.headers['x-forwarded-for'] as string | undefined)?.split(',')[0].trim() ??
    req.ip ??
    'unknown';
  const { version } = downloadVersionSchema.parse(req.query);
  const result = await downloadDataset(req.params.id, userId, ip, version);
  res.json(result);
};
