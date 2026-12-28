import { Router } from 'express';
import { getHealthSnapshot } from '../services/health.service.js';

export const healthRouter = Router();

healthRouter.get('/', async (_req, res, next) => {
  try {
    const snapshot = await getHealthSnapshot();
    res.status(200).json(snapshot);
  } catch (err) {
    next(err);
  }
});
