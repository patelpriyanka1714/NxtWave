import { Router } from 'express';
import * as projectController from '../controllers/project.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize, authorizeMinRole } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

router.get('/', authorizeMinRole('MEMBER'), projectController.listProjects);
router.get('/:id', authorizeMinRole('MEMBER'), projectController.getProject);
router.post('/', authorize('ADMIN', 'MANAGER'), projectController.createProject);
router.patch('/:id', authorize('ADMIN', 'MANAGER'), projectController.updateProject);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), projectController.deleteProject);

export default router;
