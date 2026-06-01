import { Router } from 'express';
import * as taskController from '../controllers/task.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize, authorizeMinRole } from '../middleware/authorize';

const router = Router();

router.use(authenticate);

/**
 * @openapi
 * /tasks:
 *   get:
 *     tags: [Tasks]
 *     summary: List tasks (MEMBER sees only their own; MANAGER/ADMIN see all with filters)
 *     security: [{bearerAuth: []}]
 *     parameters:
 *       - in: query
 *         name: page
 *         schema: { type: integer, default: 1 }
 *       - in: query
 *         name: limit
 *         schema: { type: integer, default: 20 }
 *       - in: query
 *         name: status
 *         schema: { type: string, enum: [TODO, IN_PROGRESS, IN_REVIEW, DONE, BLOCKED] }
 *       - in: query
 *         name: priority
 *         schema: { type: string, enum: [LOW, MEDIUM, HIGH] }
 *       - in: query
 *         name: assigneeId
 *         schema: { type: string, format: uuid }
 *       - in: query
 *         name: projectId
 *         schema: { type: string, format: uuid }
 *   post:
 *     tags: [Tasks]
 *     summary: Create a task (ADMIN or MANAGER)
 *     security: [{bearerAuth: []}]
 */
router.get('/', authorizeMinRole('MEMBER'), taskController.listTasks);
router.post('/', authorize('ADMIN', 'MANAGER'), taskController.createTask);

/**
 * @openapi
 * /tasks/analytics:
 *   get:
 *     tags: [Tasks]
 *     summary: Get overdue task count per user and avg completion time (ADMIN/MANAGER)
 *     security: [{bearerAuth: []}]
 */
router.get('/analytics', authorize('ADMIN', 'MANAGER'), taskController.getAnalytics);

/**
 * @openapi
 * /tasks/{id}:
 *   get:
 *     tags: [Tasks]
 *     summary: Get task by ID
 *     security: [{bearerAuth: []}]
 *   patch:
 *     tags: [Tasks]
 *     summary: Update task fields (MEMBER can only update their own task)
 *     security: [{bearerAuth: []}]
 *   delete:
 *     tags: [Tasks]
 *     summary: Delete task (ADMIN/MANAGER only)
 *     security: [{bearerAuth: []}]
 */
router.get('/:id', authorizeMinRole('MEMBER'), taskController.getTask);
router.patch('/:id', authorizeMinRole('MEMBER'), taskController.updateTask);
router.delete('/:id', authorize('ADMIN', 'MANAGER'), taskController.deleteTask);

/**
 * @openapi
 * /tasks/{id}/status:
 *   patch:
 *     tags: [Tasks]
 *     summary: Transition task status (assignee or MANAGER+)
 *     security: [{bearerAuth: []}]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [status]
 *             properties:
 *               status:
 *                 type: string
 *                 enum: [TODO, IN_PROGRESS, IN_REVIEW, DONE, BLOCKED]
 */
router.patch('/:id/status', authorizeMinRole('MEMBER'), taskController.transitionStatus);

export default router;
