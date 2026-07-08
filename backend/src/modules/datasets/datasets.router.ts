import { Router } from 'express';
import { authenticate, optionalAuth } from '@middlewares/authenticate';
import { upload, descriptionImageUpload } from '@middlewares/upload';
import { asyncHandler } from '@utils/asyncHandler';
import {
  createDataset,
  listDatasetsHandler,
  getDatasetDetailHandler,
  getStatsHandler,
  upvoteDatasetHandler,
  bookmarkDatasetHandler,
  updateDatasetHandler,
  deleteDatasetHandler,
  archiveDatasetHandler,
  unarchiveDatasetHandler,
  addDatasetVersionHandler,
  getDatasetVersionsHandler,
  downloadDatasetHandler,
  uploadDescriptionImageHandler,
  deleteDescriptionImageHandler,
  getPopularTagsHandler,
  getPopularCategoriesHandler,
  getTopContributorsHandler,
  getSuggestionsHandler,
  getZipEntriesHandler,
  getZipEntryPreviewHandler,
} from '@modules/datasets/datasets.controller';
import {
  listLimiter,
  downloadLimiter,
  uploadLimiter,
  upvoteLimiter,
  deleteLimiter,
  imageUploadLimiter,
} from '@middlewares/rateLimiter';

const router = Router();

// Public — optionalAuth populates req.user when a valid token is present.
// Specific sub-paths must be registered before the /:slug catch-all.
router.get('/', listLimiter, optionalAuth, asyncHandler(listDatasetsHandler));
router.get('/stats', asyncHandler(getStatsHandler));
router.get('/suggest', listLimiter, asyncHandler(getSuggestionsHandler));
router.get('/tags/popular', asyncHandler(getPopularTagsHandler));
router.get('/categories/popular', asyncHandler(getPopularCategoriesHandler));
router.get('/contributors/top', asyncHandler(getTopContributorsHandler));
router.get('/:id/download', downloadLimiter, optionalAuth, asyncHandler(downloadDatasetHandler));
router.get('/:id/versions', listLimiter, optionalAuth, asyncHandler(getDatasetVersionsHandler));
router.get('/:id/zip-entries', listLimiter, optionalAuth, asyncHandler(getZipEntriesHandler));
router.get('/:id/zip-preview', listLimiter, optionalAuth, asyncHandler(getZipEntryPreviewHandler));
router.get('/:slug', listLimiter, optionalAuth, asyncHandler(getDatasetDetailHandler));

// Auth required
router.post('/', uploadLimiter, authenticate, upload.single('file'), asyncHandler(createDataset));
router.post('/:id/upvote', upvoteLimiter, authenticate, asyncHandler(upvoteDatasetHandler));
router.post('/:id/bookmark', upvoteLimiter, authenticate, asyncHandler(bookmarkDatasetHandler));
router.post('/:id/archive', deleteLimiter, authenticate, asyncHandler(archiveDatasetHandler));
router.post('/:id/unarchive', deleteLimiter, authenticate, asyncHandler(unarchiveDatasetHandler));
router.post(
  '/:id/description/images',
  imageUploadLimiter,
  authenticate,
  descriptionImageUpload.single('image'),
  asyncHandler(uploadDescriptionImageHandler)
);
router.post(
  '/:id/versions',
  uploadLimiter,
  authenticate,
  upload.single('file'),
  asyncHandler(addDatasetVersionHandler)
);
router.put('/:id', deleteLimiter, authenticate, asyncHandler(updateDatasetHandler));

router.delete(
  '/:id/description/images',
  imageUploadLimiter,
  authenticate,
  asyncHandler(deleteDescriptionImageHandler)
);
router.delete('/:id', deleteLimiter, authenticate, asyncHandler(deleteDatasetHandler));

export default router;
