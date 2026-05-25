import { Router } from 'express';
import { authenticate, optionalAuth } from '@middlewares/authenticate';
import { upload } from '@middlewares/upload';
import { asyncHandler } from '@utils/asyncHandler';
import {
  createDataset,
  listDatasetsHandler,
  getDatasetDetailHandler,
  getStatsHandler,
  upvoteDatasetHandler,
  deleteDatasetHandler,
  downloadDatasetHandler,
} from '@modules/datasets/datasets.controller';
import {
  listLimiter,
  downloadLimiter,
  uploadLimiter,
  upvoteLimiter,
  deleteLimiter,
} from '@middlewares/rateLimiter';

const router = Router();

// Public — optionalAuth populates req.user when a valid token is present.
router.get('/', listLimiter, optionalAuth, asyncHandler(listDatasetsHandler));
router.get('/stats', asyncHandler(getStatsHandler));
router.get('/:id/download', downloadLimiter, optionalAuth, asyncHandler(downloadDatasetHandler));
router.get('/:slug', listLimiter, optionalAuth, asyncHandler(getDatasetDetailHandler));

// Auth required
router.post('/', uploadLimiter, authenticate, upload.single('file'), asyncHandler(createDataset));
router.post('/:id/upvote', upvoteLimiter, authenticate, asyncHandler(upvoteDatasetHandler));
router.delete('/:id', deleteLimiter, authenticate, asyncHandler(deleteDatasetHandler));

export default router;
