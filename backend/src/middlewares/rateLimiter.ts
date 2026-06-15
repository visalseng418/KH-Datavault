import rateLimit from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';
import logger from '@utils/logger';

// NOTE: The default in-memory store is fine for a single-instance deployment.
// At production scale with multiple server instances, replace it with a shared
// Redis store (rate-limit-redis) so limits are enforced across all instances
// rather than being tracked independently per process.

export function createRateLimiter(windowMs: number, max: number) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req: Request, res: Response, _next: NextFunction) {
      logger.warn('Rate limit hit', { ip: req.ip, method: req.method, path: req.path });
      res.setHeader('Retry-After', Math.ceil(windowMs / 1000));
      res.status(429).json({ message: 'Too many requests, please try again later.' });
    },
  });
}

const MIN_15 = 15 * 60 * 1000;
const HOUR_1 = 60 * 60 * 1000;

export const authFlowLimiter = createRateLimiter(MIN_15, 20);
export const refreshLimiter = createRateLimiter(MIN_15, 30);
export const downloadLimiter = createRateLimiter(HOUR_1, 30);
export const uploadLimiter = createRateLimiter(HOUR_1, 10);
export const upvoteLimiter = createRateLimiter(MIN_15, 60);
export const listLimiter = createRateLimiter(MIN_15, 100);
export const deleteLimiter = createRateLimiter(HOUR_1, 20);
export const imageUploadLimiter = createRateLimiter(HOUR_1, 20);
