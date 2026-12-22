import { Router } from 'express';
import { getDashboardOverview } from '../services/health.service.js';

export const dashboardRouter = Router();

dashboardRouter.get('/overview', (_req, res) => {
  res.status(200).json(getDashboardOverview());
});
