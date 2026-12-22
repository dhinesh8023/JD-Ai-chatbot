import cors from 'cors';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export const corsMiddleware = cors({
  origin(origin, callback) {
    // Allow non-browser tools (curl, health checks, server-to-server)
    if (!origin) {
      callback(null, true);
      return;
    }

    if (env.corsOrigins.includes(origin)) {
      callback(null, true);
      return;
    }

    callback(new AppError(`Origin "${origin}" is not allowed by CORS policy.`, 403, 'CORS_DENIED'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
});
