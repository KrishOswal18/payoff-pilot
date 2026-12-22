import { Router } from 'express';
import { listDebts, createDebt, getDebt, updateDebt, deleteDebt } from '../controllers/debtController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { debtSchema } from '../validators/debtSchemas.js';
import { idParams } from '../validators/common.js';

const router = Router();
router.use(requireAuth);

router.get('/', listDebts);
router.post('/', validate(debtSchema), createDebt);
router.get('/:id', validate(idParams, 'params'), getDebt);
router.put('/:id', validate(idParams, 'params'), validate(debtSchema), updateDebt);
router.delete('/:id', validate(idParams, 'params'), deleteDebt);

export default router;
