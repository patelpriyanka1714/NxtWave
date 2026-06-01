# Team Task Tracker API

A production-ready REST API for team-based task management with JWT authentication, role-based access control, Redis caching, and full Docker deployment.

---

## Quick Start

```bash
git clone <repo-url>
cd task-tracker
docker compose up --build
```

The API is live at **http://localhost:3000**
Swagger UI is at **http://localhost:3000/docs**

> On first boot, the container auto-seeds three demo accounts:
> - `admin@acme.com` / `Admin@123`
> - `manager@acme.com` / `Manager@123`
> - `member@acme.com` / `Member@123`

---

## API Overview

| Method | Endpoint | Auth | Min Role |
|--------|----------|------|----------|
| POST | `/api/auth/register` | — | — |
| POST | `/api/auth/login` | — | — |
| POST | `/api/auth/refresh` | — | — |
| POST | `/api/auth/logout` | — | — |
| GET | `/api/auth/me` | Bearer | any |
| GET/POST | `/api/users` | Bearer | ADMIN |
| GET/PATCH/DELETE | `/api/users/:id` | Bearer | ADMIN |
| GET/POST | `/api/projects` | Bearer | MEMBER+ |
| GET/PATCH/DELETE | `/api/projects/:id` | Bearer | MEMBER+ |
| GET | `/api/tasks` | Bearer | MEMBER+ |
| POST | `/api/tasks` | Bearer | MANAGER+ |
| GET | `/api/tasks/analytics` | Bearer | MANAGER+ |
| GET/PATCH/DELETE | `/api/tasks/:id` | Bearer | MEMBER+ |
| PATCH | `/api/tasks/:id/status` | Bearer | MEMBER+ |

---

## Role Permissions

| Action | ADMIN | MANAGER | MEMBER |
|--------|:-----:|:-------:|:------:|
| Manage users | ✅ | ❌ | ❌ |
| Create/edit projects | ✅ | ✅ | ❌ |
| Create/assign tasks | ✅ | ✅ | ❌ |
| View all tasks | ✅ | ✅ | ❌ |
| View own tasks | ✅ | ✅ | ✅ |
| Update own assigned task | ✅ | ✅ | ✅ |
| Transition status (any task) | ✅ | ✅ | own only |

**Role-based access** (which role can perform which action) is enforced in `src/middleware/authorize.ts` — no role checks exist in controllers. **Resource-based access** (e.g. a MEMBER can only mutate a task assigned to them) requires a database lookup and is enforced in the service layer, which is the appropriate boundary for ownership checks that cannot be resolved at the routing level.

---

## Status Transition Rules

```
TODO → IN_PROGRESS → IN_REVIEW → DONE
 ↘          ↘           ↘
        BLOCKED (reachable from any active state)
BLOCKED → TODO | IN_PROGRESS
```

Any attempt to skip a step (e.g. TODO → DONE) returns:
```json
{
  "status": 400,
  "code": "INVALID_TRANSITION",
  "message": "Invalid status transition: TODO → DONE. Allowed: IN_PROGRESS, BLOCKED"
}
```

---

## Caching Strategy

### What is cached
Task list queries are cached in Redis with a key structure of:
```
tasks:assignee:<assigneeId>:<serialized-query-params>
```
MEMBER queries are always scoped to the requesting user's ID, making the cache naturally isolated. MANAGER/ADMIN queries are cached only when an `assigneeId` filter is provided.

### TTL
Default **300 seconds** (configurable via `CACHE_TTL_SECONDS`).

### Invalidation
Cache is invalidated **write-through** on every mutation that affects a task:

| Operation | Invalidates |
|-----------|-------------|
| Create task | `tasks:assignee:<assigneeId>:*` |
| Update task (fields) | old assignee + new assignee (if changed) |
| Transition status | `tasks:assignee:<assigneeId>:*` |
| Delete task | `tasks:assignee:<assigneeId>:*` |

Invalidation uses Redis `KEYS pattern + DEL` — acceptable for the scale of a team tracker. At higher scale this would be replaced with tagged cache sets or a pub-sub pattern to avoid scanning keyspace.

---

## Database Design Decision

### MongoDB — document model and denormalization

The database is **MongoDB 7** accessed via **Mongoose 8**.

**Why MongoDB?**
Tasks are the central entity and are almost always read with their assignee, creator, and project details together. MongoDB's document model fits this naturally — task responses are self-contained objects without runtime JOINs.

**`organizationId` on the Task document (denormalization)**
In a relational schema you'd scope task queries to an org via a JOIN through the project table. In MongoDB we store `organizationId` directly on the Task document. This avoids a two-step query and lets us use a single compound index for all org-scoped task reads. The trade-off is duplicated data, but since organizations are immutable after creation this never causes consistency issues.

**Indexes on the `tasks` collection**

| Index | Purpose |
|-------|---------|
| `{ status: 1 }` | Filter by status |
| `{ assigneeId: 1 }` | "My tasks" queries |
| `{ dueDate: 1 }` | Overdue task range scans |
| `{ projectId: 1 }` | Tasks in a project |
| `{ priority: 1 }` | Priority filter |
| `{ organizationId: 1 }` | Org-scoped queries (hits every query) |

A compound index `{ organizationId: 1, assigneeId: 1, status: 1 }` would be the first optimization as query volume grows.

### Refresh token collection
Refresh tokens are stored as opaque strings (not JWTs) so they can be revoked deterministically. On rotation the old token is deleted and a new one is issued.

---

## Error Response Format

All errors follow a consistent shape:
```json
{
  "status": 400,
  "code": "VALIDATION_ERROR",
  "message": "due_date must be a future date"
}
```

Common codes: `VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `INVALID_TRANSITION`, `RATE_LIMIT_EXCEEDED`, `INTERNAL_ERROR`.

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Runtime | Node.js 20 + TypeScript |
| Framework | Express 4 |
| ODM | Mongoose 8 |
| Database | MongoDB 7 |
| Cache | Redis 7 via ioredis |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| Validation | Zod |
| Docs | Swagger UI (OpenAPI 3.0) |
| Container | Docker + Docker Compose |

---

## Project Structure

```
src/
├── app.ts                 # Express entry point, middleware, route wiring
├── swagger.ts             # Inline OpenAPI spec
├── config/
│   ├── env.ts             # Zod-validated env vars
│   ├── database.ts        # Mongoose connection
│   └── redis.ts           # ioredis client + cache key helpers
├── models/                # Mongoose schemas & models
│   ├── Organization.ts
│   ├── User.ts
│   ├── RefreshToken.ts
│   ├── Project.ts
│   └── Task.ts
├── middleware/
│   ├── authenticate.ts    # JWT verification → req.user
│   ├── authorize.ts       # RBAC (role + min-role guards)
│   ├── validate.ts        # Zod schema validation per route
│   └── errorHandler.ts    # Centralized error + 404 handler
├── controllers/           # HTTP layer — parse, delegate, respond
├── services/              # Business logic — auth, users, projects, tasks
├── routes/                # Route definitions with JSDoc annotations
├── utils/
│   ├── ApiError.ts        # Typed error class with factory methods
│   ├── response.ts        # sendSuccess / sendPaginated helpers
│   └── logger.ts          # Winston logger
└── types/
    ├── express.d.ts       # req.user type augmentation
    └── index.ts           # Shared domain types (Role, Priority, TaskStatus)
```

---

## Local Development (without Docker)

```bash
cp .env.example .env
# Edit .env with your local MongoDB and Redis URLs

npm install
npm run dev
```

---

## What I Would Improve Given More Time

1. **Compound indexes** — add `{ organizationId: 1, assigneeId: 1, status: 1 }` for the most common "my open tasks" query.
2. **Redis scan-free invalidation** — replace `KEYS pattern` with a set-based tag registry so invalidation doesn't block the keyspace at scale.
3. **WebSocket notifications** — emit `task.status_changed` events via Socket.IO when status transitions; clients subscribe per assignee.
4. **Integration tests** — Jest + Supertest covering the auth flow, RBAC enforcement, and the status transition state machine.
5. **Refresh token family tracking** — detect token reuse (if a revoked token is replayed, revoke the entire family).
6. **Pagination cursor** — replace page/offset with keyset pagination for large datasets.
7. **Audit log collection** — append-only record of every task mutation for compliance.
8. **CI/CD** — GitHub Actions pipeline: lint → test → build Docker image → push to registry.

---

## Bonus Features Implemented

- **Analytics endpoint** (`GET /api/tasks/analytics`) — overdue task count per user and average task completion time in hours (via MongoDB aggregation pipeline).
- **Swagger UI** at `/docs` — full OpenAPI 3.0 spec with request/response schemas.
