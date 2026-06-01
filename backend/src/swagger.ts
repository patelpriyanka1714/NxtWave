export const swaggerSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Team Task Tracker API',
    version: '1.0.0',
    description:
      'REST API for a team-based task tracker with JWT authentication, RBAC, and Redis caching.',
  },
  servers: [{ url: '/api', description: 'Default server' }],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
    schemas: {
      Error: {
        type: 'object',
        properties: {
          status: { type: 'integer' },
          code: { type: 'string' },
          message: { type: 'string' },
        },
      },
      User: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          email: { type: 'string', format: 'email' },
          name: { type: 'string' },
          role: { type: 'string', enum: ['ADMIN', 'MANAGER', 'MEMBER'] },
          organizationId: { type: 'string', format: 'uuid' },
          isActive: { type: 'boolean' },
          createdAt: { type: 'string', format: 'date-time' },
        },
      },
      Project: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          name: { type: 'string' },
          description: { type: 'string', nullable: true },
          organizationId: { type: 'string', format: 'uuid' },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      Task: {
        type: 'object',
        properties: {
          id: { type: 'string', format: 'uuid' },
          title: { type: 'string' },
          description: { type: 'string', nullable: true },
          priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] },
          status: {
            type: 'string',
            enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'],
          },
          assignee: { $ref: '#/components/schemas/UserRef', nullable: true },
          creator: { $ref: '#/components/schemas/UserRef' },
          project: { $ref: '#/components/schemas/ProjectRef' },
          dueDate: { type: 'string', format: 'date-time', nullable: true },
          completedAt: { type: 'string', format: 'date-time', nullable: true },
          createdAt: { type: 'string', format: 'date-time' },
          updatedAt: { type: 'string', format: 'date-time' },
        },
      },
      UserRef: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          email: { type: 'string' },
        },
      },
      ProjectRef: {
        type: 'object',
        properties: { id: { type: 'string' }, name: { type: 'string' } },
      },
      Pagination: {
        type: 'object',
        properties: {
          total: { type: 'integer' },
          page: { type: 'integer' },
          limit: { type: 'integer' },
          totalPages: { type: 'integer' },
          hasNext: { type: 'boolean' },
          hasPrev: { type: 'boolean' },
        },
      },
    },
  },
  paths: {
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Register a new organization and admin user',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'name', 'organizationName'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@acme.com' },
                  password: { type: 'string', minLength: 8, example: 'Admin@123' },
                  name: { type: 'string', example: 'Alice Admin' },
                  organizationName: { type: 'string', example: 'Acme Corp' },
                },
              },
            },
          },
        },
        responses: {
          '201': {
            description: 'Registration successful',
            content: {
              'application/json': {
                schema: {
                  type: 'object',
                  properties: {
                    status: { type: 'integer', example: 201 },
                    data: {
                      type: 'object',
                      properties: {
                        user: { $ref: '#/components/schemas/User' },
                        accessToken: { type: 'string' },
                        refreshToken: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
          '409': { description: 'Email already registered', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Login',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password'],
                properties: {
                  email: { type: 'string', format: 'email', example: 'admin@acme.com' },
                  password: { type: 'string', example: 'Admin@123' },
                },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Login successful' },
          '401': { description: 'Invalid credentials', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
        },
      },
    },
    '/auth/refresh': {
      post: {
        tags: ['Auth'],
        summary: 'Rotate refresh token',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: { '200': { description: 'New tokens issued' } },
      },
    },
    '/auth/logout': {
      post: {
        tags: ['Auth'],
        summary: 'Logout (revoke refresh token)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['refreshToken'],
                properties: { refreshToken: { type: 'string' } },
              },
            },
          },
        },
        responses: { '200': { description: 'Logged out' } },
      },
    },
    '/auth/me': {
      get: {
        tags: ['Auth'],
        summary: 'Get current user',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Current user profile' } },
      },
    },
    '/users': {
      get: {
        tags: ['Users'],
        summary: 'List users in organization (ADMIN only)',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
        ],
        responses: { '200': { description: 'Paginated user list' }, '403': { description: 'Forbidden' } },
      },
      post: {
        tags: ['Users'],
        summary: 'Create user (ADMIN only)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['email', 'password', 'name'],
                properties: {
                  email: { type: 'string', format: 'email' },
                  password: { type: 'string', minLength: 8 },
                  name: { type: 'string' },
                  role: { type: 'string', enum: ['ADMIN', 'MANAGER', 'MEMBER'], default: 'MEMBER' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'User created' }, '409': { description: 'Email taken' } },
      },
    },
    '/users/{id}': {
      get: { tags: ['Users'], summary: 'Get user by ID (ADMIN only)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'User' } } },
      patch: { tags: ['Users'], summary: 'Update user (ADMIN only)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, role: { type: 'string', enum: ['ADMIN', 'MANAGER', 'MEMBER'] }, isActive: { type: 'boolean' } } } } } }, responses: { '200': { description: 'Updated user' } } },
      delete: { tags: ['Users'], summary: 'Delete user (ADMIN only)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
    },
    '/projects': {
      get: { tags: ['Projects'], summary: 'List projects', security: [{ bearerAuth: [] }], responses: { '200': { description: 'Projects' } } },
      post: { tags: ['Projects'], summary: 'Create project (ADMIN/MANAGER)', security: [{ bearerAuth: [] }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', required: ['name'], properties: { name: { type: 'string' }, description: { type: 'string' } } } } } }, responses: { '201': { description: 'Created' } } },
    },
    '/projects/{id}': {
      get: { tags: ['Projects'], summary: 'Get project', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Project' } } },
      patch: { tags: ['Projects'], summary: 'Update project (ADMIN/MANAGER)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { name: { type: 'string' }, description: { type: 'string' } } } } } }, responses: { '200': { description: 'Updated' } } },
      delete: { tags: ['Projects'], summary: 'Delete project (ADMIN/MANAGER)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
    },
    '/tasks': {
      get: {
        tags: ['Tasks'],
        summary: 'List tasks with filters and pagination',
        security: [{ bearerAuth: [] }],
        parameters: [
          { in: 'query', name: 'page', schema: { type: 'integer', default: 1 } },
          { in: 'query', name: 'limit', schema: { type: 'integer', default: 20 } },
          { in: 'query', name: 'status', schema: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'] } },
          { in: 'query', name: 'priority', schema: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] } },
          { in: 'query', name: 'assigneeId', schema: { type: 'string', format: 'uuid' } },
          { in: 'query', name: 'projectId', schema: { type: 'string', format: 'uuid' } },
        ],
        responses: { '200': { description: 'Paginated task list' } },
      },
      post: {
        tags: ['Tasks'],
        summary: 'Create task (ADMIN/MANAGER)',
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['title', 'projectId'],
                properties: {
                  title: { type: 'string' },
                  description: { type: 'string' },
                  priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'], default: 'MEDIUM' },
                  assigneeId: { type: 'string', format: 'uuid' },
                  projectId: { type: 'string', format: 'uuid' },
                  dueDate: { type: 'string', format: 'date-time' },
                },
              },
            },
          },
        },
        responses: { '201': { description: 'Task created' }, '400': { $ref: '#/components/schemas/Error' } },
      },
    },
    '/tasks/analytics': {
      get: {
        tags: ['Tasks'],
        summary: 'Analytics — overdue count per user + avg completion time (ADMIN/MANAGER)',
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Analytics data' } },
      },
    },
    '/tasks/{id}': {
      get: { tags: ['Tasks'], summary: 'Get task', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Task' } } },
      patch: { tags: ['Tasks'], summary: 'Update task fields', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], requestBody: { required: true, content: { 'application/json': { schema: { type: 'object', properties: { title: { type: 'string' }, description: { type: 'string' }, priority: { type: 'string', enum: ['LOW', 'MEDIUM', 'HIGH'] }, assigneeId: { type: 'string', nullable: true }, dueDate: { type: 'string', format: 'date-time', nullable: true } } } } } }, responses: { '200': { description: 'Updated task' } } },
      delete: { tags: ['Tasks'], summary: 'Delete task (ADMIN/MANAGER)', security: [{ bearerAuth: [] }], parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }], responses: { '200': { description: 'Deleted' } } },
    },
    '/tasks/{id}/status': {
      patch: {
        tags: ['Tasks'],
        summary: 'Transition task status',
        security: [{ bearerAuth: [] }],
        parameters: [{ in: 'path', name: 'id', required: true, schema: { type: 'string' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['status'],
                properties: { status: { type: 'string', enum: ['TODO', 'IN_PROGRESS', 'IN_REVIEW', 'DONE', 'BLOCKED'] } },
              },
            },
          },
        },
        responses: {
          '200': { description: 'Status updated' },
          '400': { description: 'Invalid transition', content: { 'application/json': { schema: { $ref: '#/components/schemas/Error' } } } },
          '403': { description: 'Not the assignee or manager' },
        },
      },
    },
  },
  tags: [
    { name: 'Auth', description: 'Authentication and token management' },
    { name: 'Users', description: 'User management (ADMIN only)' },
    { name: 'Projects', description: 'Project management' },
    { name: 'Tasks', description: 'Task CRUD, status transitions, and analytics' },
  ],
};
