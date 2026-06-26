import multer, { MulterError } from 'multer';
import { ValidationError } from '@utils/errors';
import logger from '@utils/logger';
import { FILE_FORMATS } from '@shared/types/dataset.types';

const ALLOWED_EXTENSIONS = new Set(FILE_FORMATS);
const MAX_FILE_SIZE_BYTES = 500 * 1024 * 1024; // 100 MB


function rejectTraversal(req: Express.Request, filename: string): boolean {
  if (/\.\.|[/\\]/.test(filename)) {
    logger.warn('File upload rejected — path traversal attempt', {
      ip: (req as any).ip, // eslint-disable-line @typescript-eslint/no-explicit-any
      filename,
    });
    return true;
  }
  return false;
}

export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter(req, file, cb) {
    if (rejectTraversal(req, file.originalname)) {
      return cb(new ValidationError('Invalid filename'));
    }
    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (!(ALLOWED_EXTENSIONS as Set<string>).has(ext)) {
      logger.warn('File upload rejected — unsupported extension', {
        ip: (req as any).ip, // eslint-disable-line @typescript-eslint/no-explicit-any
        filename: file.originalname,
        ext,
      });
      return cb(
        new ValidationError(
          `Unsupported file type ".${ext}". Allowed formats: ${[...ALLOWED_EXTENSIONS].join(', ')}`
        )
      );
    }
    cb(null, true);
  },
});

const ALLOWED_IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif']);
const MAX_AVATAR_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_SIZE_BYTES },
  fileFilter(req, file, cb) {
    if (rejectTraversal(req, file.originalname)) {
      return cb(new ValidationError('Invalid filename'));
    }
    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
      logger.warn('Avatar upload rejected — unsupported extension', {
        ip: (req as any).ip, // eslint-disable-line @typescript-eslint/no-explicit-any
        filename: file.originalname,
        ext,
      });
      return cb(
        new ValidationError(`Unsupported image type ".${ext}". Allowed: jpg, jpeg, png, webp, gif`)
      );
    }
    cb(null, true);
  },
});

const ALLOWED_DESCRIPTION_IMAGE_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_DESCRIPTION_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB

export const descriptionImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_DESCRIPTION_IMAGE_BYTES },
  fileFilter(req, file, cb) {
    if (rejectTraversal(req, file.originalname)) {
      return cb(new ValidationError('Invalid filename'));
    }
    if (!ALLOWED_DESCRIPTION_IMAGE_MIMES.has(file.mimetype)) {
      logger.warn('Description image rejected — unsupported MIME type', {
        ip: (req as any).ip, // eslint-disable-line @typescript-eslint/no-explicit-any
        filename: file.originalname,
        mimetype: file.mimetype,
      });
      return cb(
        new ValidationError(
          `Unsupported image type "${file.mimetype}". Allowed: image/jpeg, image/png, image/webp, image/gif`
        )
      );
    }
    cb(null, true);
  },
});

export { MulterError };
