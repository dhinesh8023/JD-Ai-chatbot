import { Router } from 'express';
import { getHealthSnapshot } from '../services/health.service.js';

export const healthRouter = Router();

healthRouter.get('/', (_req, res) => {
  res.status(200).json(getHealthSnapshot());
});
