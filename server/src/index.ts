import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { connectDatabase, getDbDriver } from './db/store.js';
import { generalLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/error.js';

import healthRouter from './routes/health.js';
import authRouter from './routes/auth.js';
import dashboardRouter from './routes/dashboard.js';
import scansRouter from './routes/scans.js';
import notificationsRouter from './routes/notifications.js';
import newsRouter from './routes/news.js';
import quizRouter from './routes/quiz.js';
import adminRouter from './routes/admin.js';

async function bootstrap() {
  await connectDatabase();

  const app = express();
  if (env.trustProxy > 0) {
    app.set('trust proxy', env.trustProxy);
  }

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.corsOrigins.includes(origin) || env.corsOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} is not allowed by CORS policy.`));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));
  app.use(cookieParser());
  app.use('/api', generalLimiter);

  app.get('/', (_req, res) => {
    res.json({
      service: 'CYBERSHIELD API',
      status: 'running',
      database: getDbDriver(),
      health: '/api/health',
    });
  });

  app.use('/api/health', healthRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/dashboard', dashboardRouter);
  app.use('/api/scans', scansRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/news', newsRouter);
  app.use('/api/quiz', quizRouter);
  app.use('/api/admin', adminRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  app.listen(env.port, () => {
    console.log(
      `[CYBERSHIELD] Server running on http://localhost:${env.port} (env=${env.nodeEnv}, db=${getDbDriver()})`
    );
  });
}

bootstrap().catch((err) => {
  console.error('[CYBERSHIELD] Fatal startup error:', err);
  process.exit(1);
});
