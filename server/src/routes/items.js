import { Router } from 'express';
import { create, getOne, list, remove, update } from '../controllers/itemController.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createItemSchema,
  listItemsQuerySchema,
  updateItemSchema,
} from '../validations/item.schema.js';

const router = Router();

router.use(authenticate);

router.get('/', validate(listItemsQuerySchema, 'query'), list);
router.post('/', validate(createItemSchema), create);
router.get('/:id', getOne);
router.put('/:id', validate(updateItemSchema), update);
router.delete('/:id', remove);

export default router;
