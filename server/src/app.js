import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import { env } from './config/env.js';
import { authRoutes } from './routes/authRoutes.js';
import debtRoutes from './routes/debtRoutes.js';
import { planRouter, savedPlanRouter } from './routes/planRoutes.js';
import { notFound, errorHandler } from './middleware/errorHandler.js';

// Options exist so tests can build an app with a tiny rate limit.
export function createApp({ authRateLimit = env.authRateLimit } = {}) {
  const app = express();

  // Render sits in front of the app as a proxy; this makes req.ip the real visitor IP,
  // which the login rate limit depends on.
  if (env.nodeEnv === 'production') app.set('trust proxy', 1);

  app.use(helmet());
  app.use(cors({ origin: env.clientUrl }));
  app.use(express.json({ limit: '50kb' }));
  if (env.nodeEnv === 'development') app.use(morgan('dev'));

  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes({ rateLimit: authRateLimit }));
  app.use('/api/debts', debtRoutes);
  app.use('/api/plan', planRouter);
  app.use('/api/plans', savedPlanRouter);
  app.use('/api', notFound);

  // In production one server does everything: it also serves the built React app.
  const clientBuild = path.resolve(import.meta.dirname, '../../client/dist');
  if (env.nodeEnv === 'production' && fs.existsSync(clientBuild)) {
    app.use(express.static(clientBuild));
    // Any other path is a React route (e.g. /plan), so send index.html and let React decide
    app.get('/{*any}', (_req, res) => res.sendFile(path.join(clientBuild, 'index.html')));
  }

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
