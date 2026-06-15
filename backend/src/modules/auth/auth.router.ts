import { Router, Request, Response, NextFunction } from 'express';
import passport from 'passport';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import { env } from '@config/env';
import { upsertUser } from '@modules/auth/auth.service';
import { handleGoogleCallback, refresh, logout, getMe } from '@modules/auth/auth.controller';
import { authenticate } from '@middlewares/authenticate';
import { asyncHandler } from '@utils/asyncHandler';
import { authFlowLimiter, refreshLimiter } from '@middlewares/rateLimiter';

passport.use(
  new GoogleStrategy(
    {
      clientID: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      callbackURL: env.GOOGLE_REDIRECT_URI,
    },
    async (_accessToken, _refreshToken, profile, done) => {
      try {
        const { user } = await upsertUser(profile);
        done(null, { id: user.id, email: user.email, username: user.username });
      } catch (error) {
        done(error as Error);
      }
    }
  )
);

const router = Router();

// Accept an optional ?intent=signin|register and encode it in the OAuth state so it
// survives the Google redirect. The NullStateStore (session: false) does not validate
// state, so the value is passed through as-is and readable in the callback.
router.get('/google', authFlowLimiter, (req: Request, res: Response, next: NextFunction) => {
  const intent = req.query.intent === 'register' ? 'register' : 'signin';
  passport.authenticate('google', {
    scope: ['profile', 'email'],
    session: false,
    state: intent,
  })(req, res, next);
});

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
