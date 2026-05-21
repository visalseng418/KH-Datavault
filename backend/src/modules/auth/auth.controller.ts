import { Request, Response } from 'express';
import { signToken, getUserById } from '@modules/auth/auth.service';
import { env } from '@config/env';
import { NotFoundError } from '@utils/errors';

const COOKIE_NAME = 'token';

const cookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax' as const,
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days — matches JWT_EXPIRES_IN
};

export const handleGoogleCallback = (req: Request, res: Response): void => {
  const token = signToken(req.user as Express.User);
  res.cookie(COOKIE_NAME, token, cookieOptions);
  res.redirect(`${env.CLIENT_URL}/auth/callback`);
};

export const logout = (_req: Request, res: Response): void => {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
  });
  res.status(200).json({ message: 'Logged out' });
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  const user = await getUserById(req.user!.id);
  if (!user) throw new NotFoundError('User not found');

  const { id, email, name, avatarUrl, bio, createdAt } = user;
  res.json({ id, email, name, avatarUrl, bio, createdAt });
};
