import { Request, Response } from 'express';
import { signAccessToken, signRefreshToken, verifyRefreshToken, getUserById } from '@modules/auth/auth.service';
import { env, REFRESH_TOKEN_LIFETIME_MS } from '@config/env';
import { NotFoundError, UnauthorizedError } from '@utils/errors';

const REFRESH_COOKIE = 'refresh_token';

const refreshCookieOptions = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: 'lax' as const,
  maxAge: REFRESH_TOKEN_LIFETIME_MS,
};

export const handleGoogleCallback = (req: Request, res: Response): void => {
  const user = req.user as Express.User;
  const refreshToken = signRefreshToken(user);
  res.clearCookie('token', { httpOnly: true, secure: env.isProduction, sameSite: 'lax' });
  res.cookie(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
  // New / incomplete users go to onboarding; returning users land on home.
  const redirectTo = user.username ? '/' : '/onboarding';
  res.redirect(`${env.CLIENT_URL}${redirectTo}`);
};

export const refresh = async (req: Request, res: Response): Promise<void> => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) throw new UnauthorizedError('No refresh token');

  const payload = verifyRefreshToken(token);
  if (!payload) throw new UnauthorizedError('Invalid or expired refresh token');

  const user = await getUserById(payload.id);
  if (!user) throw new UnauthorizedError('User not found');

  const newAccessToken = signAccessToken(user);
  const newRefreshToken = signRefreshToken(user);

  res.cookie(REFRESH_COOKIE, newRefreshToken, refreshCookieOptions);

  const { id, email, name, avatarUrl, bio, username, hasAgreedToTerms, createdAt } = user;
  res.json({ accessToken: newAccessToken, user: { id, email, name, avatarUrl, bio, username, hasAgreedToTerms, createdAt } });
};

export const logout = (_req: Request, res: Response): void => {
  res.clearCookie(REFRESH_COOKIE, {
    httpOnly: true,
    secure: env.isProduction,
    sameSite: 'lax',
  });
  res.status(200).json({ message: 'Logged out' });
};

export const getMe = async (req: Request, res: Response): Promise<void> => {
  const user = await getUserById(req.user!.id);
  if (!user) throw new NotFoundError('User not found');
  const { id, email, name, avatarUrl, bio, username, hasAgreedToTerms, createdAt } = user;
  res.json({ id, email, name, avatarUrl, bio, username, hasAgreedToTerms, createdAt });
};
