import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from '@utils/errors';
import { MulterError } from '@middlewares/upload';
import logger from '@utils/logger';

export const errorHandler = (
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void => {
  if (res.headersSent) return;

  if (err instanceof ZodError) {
    const details = err.issues.map((e) => ({
      field: e.path.join('.'),
      message: e.message,
    }));
    logger.warn('Validation error', { path: req.path, details });
    res.status(422).json({ error: 'Validation failed', details });
    return;
  }

  if (err instanceof MulterError) {
    let message = `Upload error: ${err.message}`;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = err.field === 'file'
        ? 'File too large. Maximum allowed size is 500 MB.'
        : 'File too large. Maximum allowed size is 5 MB.';
    }
    logger.warn('Multer error', { code: err.code, field: err.field, path: req.path });
    res.status(422).json({ error: message });
    return;
  }

  if (err instanceof AppError) {
    logger.warn(`${err.statusCode} ${err.message}`, { path: req.path, method: req.method });
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  logger.error('Unhandled error', { error: err.message, stack: err.stack, path: req.path });
  res.status(500).json({ error: 'Internal server error' });
};
