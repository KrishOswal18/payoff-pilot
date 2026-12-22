import { Router } from 'express';
import {
  getPlan,
  getWhatIf,
  getTargetBudget,
  listSavedPlans,
  savePlan,
  deleteSavedPlan,
} from '../controllers/planController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { planSchema, whatIfSchema, targetSchema, savePlanSchema } from '../validators/planSchemas.js';
import { idParams } from '../validators/common.js';

// Simulations: /api/plan
export const planRouter = Router();
planRouter.use(requireAuth);
planRouter.post('/', validate(planSchema), getPlan);
planRouter.post('/what-if', validate(whatIfSchema), getWhatIf);
planRouter.post('/target', validate(targetSchema), getTargetBudget);

// Saved snapshots: /api/plans
export const savedPlanRouter = Router();
savedPlanRouter.use(requireAuth);
savedPlanRouter.get('/', listSavedPlans);
savedPlanRouter.post('/', validate(savePlanSchema), savePlan);
savedPlanRouter.delete('/:id', validate(idParams, 'params'), deleteSavedPlan);
