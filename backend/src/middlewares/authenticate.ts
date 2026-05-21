import { Request, Response, NextFunction } from 'express';
import { verifyToken } from '@modules/auth/auth.service';
import { UnauthorizedError } from '@utils/errors';

export const authenticate = (req: Request, _res: Response, next: NextFunction): void => {
  const token = req.cookies?.token as string | undefined;
  if (!token) return next(new UnauthorizedError('Authentication required'));

  const payload = verifyToken(token);
  if (!payload) return next(new UnauthorizedError('Invalid or expired token'));

  req.user = payload;
  next();
};

export const optionalAuth = (req: Request, _res: Response, next: NextFunction): void => {
  const token = req.cookies?.token as string | undefined;
  if (token) {
    const payload = verifyToken(token);
    if (payload) req.user = payload;
  }
  next();
};
