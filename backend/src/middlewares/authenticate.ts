import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken } from '@modules/auth/auth.service';
import { UnauthorizedError } from '@utils/errors';
import logger from '@utils/logger';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return next(new UnauthorizedError('Authentication required'));
  }
  const payload = verifyAccessToken(authHeader.slice(7));
  if (!payload) {
    logger.warn('Failed auth attempt — invalid or expired token', {
      ip: req.ip,
      method: req.method,
      path: req.path,
    });
    return next(new UnauthorizedError('Invalid or expired token'));
  }
  req.user = payload;
  next();
};

export const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const payload = verifyAccessToken(authHeader.slice(7));
    if (payload) req.user = payload;
  }
  next();
};
