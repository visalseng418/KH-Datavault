import multer from 'multer';
import { ValidationError } from '@utils/errors';

const ALLOWED_EXTENSIONS = new Set(['csv', 'json', 'xlsx', 'parquet', 'zip']);
const MAX_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB

/**
 * Multer middleware configured for in-memory storage.
 * Files are held as req.file.buffer and streamed to R2 — never written to disk.
 * Use as: router.post('/datasets', upload.single('file'), controller)
 */
export const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE_BYTES },
  fileFilter(_req, file, cb) {
    const ext = file.originalname.split('.').pop()?.toLowerCase() ?? '';
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(
        new ValidationError(
          `Unsupported file type ".${ext}". Allowed formats: ${[...ALLOWED_EXTENSIONS].join(', ')}`
        )
      );
    }
    cb(null, true);
  },
});
