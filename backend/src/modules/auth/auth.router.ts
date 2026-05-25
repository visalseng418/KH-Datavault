import { Router } from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from '@config/env';
import { upsertUser } from '@modules/auth/auth.service';
import { handleGoogleCallback, refresh, logout, getMe } from '@modules/auth/auth.controller';
import { authenticate } from '@middlewares/authenticate';
import { asyncHandler } from '@utils/asyncHandler';
import { authFlowLimiter, refreshLimiter } from '@middlewares/rateLimiter';

// Register the Google OAuth2 strategy once at module load.
// session: false throughout — auth state is carried by the HttpOnly JWT cookie.
passport.use(
  new GoogleStrategy(
    {
      clientID: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL: env.GOOGLE_REDIRECT_URI,
    },
    async (_accessToken, _refreshToken, profile, done) => {
      try {
        const user = await upsertUser(profile);
        done(null, { id: user.id, email: user.email });
      } catch (error) {
        done(error as Error);
      }
    }
  )
);

const router = Router();

// Kick off the OAuth2 flow — browser is redirected to Google's consent screen.
router.get(
  '/google',
  authFlowLimiter,
  passport.authenticate('google', { scope: ['profile', 'email'], session: false })
);

// Google redirects back here with ?code=... after the user consents.
router.get(
  '/google/callback',
  authFlowLimiter,
  passport.authenticate('google', {
    session: false,
    failureRedirect: `${env.CLIENT_URL}/auth/error`,
  }),
  handleGoogleCallback
);

router.post('/refresh', refreshLimiter, asyncHandler(refresh));
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, asyncHandler(getMe));

export default router;
