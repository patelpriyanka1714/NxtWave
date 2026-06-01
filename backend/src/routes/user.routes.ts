import { Router } from 'express';
import * as userController from '../controllers/user.controller';
import { authenticate } from '../middleware/authenticate';
import { authorize } from '../middleware/authorize';

const router = Router();

router.use(authenticate, authorize('ADMIN'));

/**
 * @openapi
 * /users:
 *   get:
 *     tags: [Users]
 *     summary: List all users in organization (ADMIN only)
 *     security: [{bearerAuth: []}]
 *   post:
 *     tags: [Users]
 *     summary: Create a new user (ADMIN only)
 *     security: [{bearerAuth: []}]
 */
router.get('/', userController.listUsers);
router.post('/', userController.createUser);

/**
 * @openapi
 * /users/{id}:
 *   get:
 *     tags: [Users]
 *     summary: Get user by ID (ADMIN only)
 *     security: [{bearerAuth: []}]
 *   patch:
 *     tags: [Users]
 *     summary: Update user (ADMIN only)
 *     security: [{bearerAuth: []}]
 *   delete:
 *     tags: [Users]
 *     summary: Delete user (ADMIN only)
 *     security: [{bearerAuth: []}]
 */
router.get('/:id', userController.getUser);
router.patch('/:id', userController.updateUser);
router.delete('/:id', userController.deleteUser);

export default router;
