import { Router } from 'express';
import { authenticate } from '@middlewares/authenticate';
import { upload } from '@middlewares/upload';
import { asyncHandler } from '@utils/asyncHandler';
import { createDataset } from '@modules/datasets/datasets.controller';

const router = Router();

// POST /api/datasets — upload (auth required, multipart/form-data)
router.post('/', authenticate, upload.single('file'), asyncHandler(createDataset));

export default router;
