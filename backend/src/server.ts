import '@config/env'; // Must be first — loads .env and crashes if any required vars are missing
import app from './app';
import logger from '@utils/logger';
import { env } from '@config/env';

const server = app.listen(env.PORT, () => {
  logger.info(`Server running on port ${env.PORT} in ${env.NODE_ENV} mode`);
});

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection', { reason });
  server.close(() => process.exit(1));
});

process.on('uncaughtException', (error: Error) => {
  logger.error('Uncaught exception', { error: error.message, stack: error.stack });
  server.close(() => process.exit(1));
});
