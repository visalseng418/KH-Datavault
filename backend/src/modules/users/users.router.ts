import { Router } from 'express';
import { authenticate } from '@middlewares/authenticate';
import { avatarUpload } from '@middlewares/upload';
import { asyncHandler } from '@utils/asyncHandler';
import { getMyDatasetsHandler, getProfileHandler, uploadAvatarHandler, updateProfileHandler, deleteAccountHandler } from '@modules/users/users.controller';

const router = Router();

// /me routes must be registered before /:id to prevent "me" matching as a user ID.
router.get('/me/datasets', authenticate, asyncHandler(getMyDatasetsHandler));
router.post('/me/avatar', authenticate, avatarUpload.single('avatar'), asyncHandler(uploadAvatarHandler));
router.put('/me', authenticate, asyncHandler(updateProfileHandler));
router.delete('/me', authenticate, asyncHandler(deleteAccountHandler));
router.get('/:id', asyncHandler(getProfileHandler));

export default router;
