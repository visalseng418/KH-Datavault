import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import passport from 'passport';
import { env } from '@config/env';
import { errorHandler } from '@middlewares/errorHandler';
import authRouter from '@modules/auth/auth.router';
import datasetsRouter from '@modules/datasets/datasets.router';
import usersRouter from '@modules/users/users.router';

const app = express();

app.set('trust proxy', 1);
app.use(helmet());
app.use(
  cors({ origin: env.CLIENT_URL, credentials: true, methods: ['GET', 'POST', 'PUT', 'DELETE'] })
);
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(passport.initialize());

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api/datasets', datasetsRouter);
app.use('/api/users', usersRouter);

// Must be last — catches all errors forwarded via next(error)
app.use(errorHandler);

export default app;
