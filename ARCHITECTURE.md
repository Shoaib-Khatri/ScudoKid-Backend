# ScudoKid Backend — Architecture & Folder Structure

This document describes the codebase **as it currently exists on disk**.

## Tech stack

- **Runtime**: Node.js + TypeScript, run via `ts-node`/`nodemon` in dev, compiled with `tsc` for production
- **Framework**: Express 4
- **Database**: PostgreSQL via Sequelize (hosted on Aiven, TLS required)
- **Cache/session store**: Redis (`redis` npm client v4 API, hosted on Aiven/Valkey)
- **Security**: `helmet`, `cors`
- **File uploads**: `multer`
- **Auth**: `bcryptjs` for password hashing, `joi` for request validation
- **Error modeling**: `@hapi/boom`
- **i18n**: minimal dictionary-based message translation (`en`/`ur`/`ar`)
- **Process manager (dev)**: `nodemon`

## NPM scripts

| Script | Command | Purpose |
|---|---|---|
| `dev` | `nodemon src/index.ts` | Runs the server from TS source (via `nodemon.json` → `ts-node`), restarting on file changes |
| `build` | `tsc` | Compiles TypeScript to `dist/` per `tsconfig.json` (`rootDir: ./src`, so `dist/` mirrors `src/` directly) |
| `start` | `node dist/index.js` | Runs the compiled production build |

## Folder structure

Everything lives under `src/` — the only other top-level folders are `node_modules/` and `uploads/` (Multer's disk storage destination, kept outside `src/` since it's runtime-generated content, not source).

```
ScudoKid-Backend/
├── .env / .env.example
├── nodemon.json                 # Dev watch paths + ts-node exec config
├── package.json
├── tsconfig.json                 # rootDir/include: src/
├── uploads/                      # Multer's disk storage destination
└── src/
    ├── index.ts                  # Application entry point
    ├── config/                   # Infrastructure connections (DB, Redis)
    │   ├── database.ts           # Sequelize instance, connectDatabase(), syncDatabase()
    │   └── redis.ts               # Redis client, connectRedis()
    ├── schema/                    # Every Joi validation schema in the app
    │   └── auth.schema.ts         # registerSchema, loginSchema
    ├── helper/                    # Generic, stateless utility functions
    │   ├── asyncHandler.ts
    │   └── auth-helpers.ts        # signAccessToken(), verifyAccessToken()
    ├── interfaces/                # Shared TypeScript contracts
    │   ├── error.interface.ts
    │   ├── example.interface.ts
    │   ├── response.interface.ts
    │   └── user.interface.ts
    ├── middleware/                # Express middleware used app-wide
    │   ├── auth.middleware.ts     # resolveAuthenticatedUser() & authMiddleware
    │   ├── errorHandler.middleware.ts
    │   ├── notFound.middleware.ts
    │   ├── response.middleware.ts
    │   ├── security.ts
    │   └── upload.middleware.ts
    ├── models/                    # Sequelize models
    │   ├── User.ts
    │   └── index.ts
    ├── services/                  # App-level orchestration
    │   ├── bootstrap.ts           # DB/Redis connect + initSocket(httpServer) + server listen
    │   ├── email.service.ts
    │   └── firebase.service.ts
    ├── socket/                    # Socket.IO WebSocket subsystem
    │   ├── handshake.ts           # JWT authentication handshake middleware
    │   ├── index.ts               # initSocket(), emit helpers, periodic revalidation
    │   └── handlers/
    │       └── example.ts         # Example real-time feature event handler
    ├── constant/                  # Shared constants
    │   └── socket.ts              # SOCKET_EVENTS, SocketEvents, SOCKET_ROOMS
    ├── i18n/                      # Locale type + message dictionary
    ├── routes/
    │   └── index.ts               # Central API router (mounts every module's routes under /api)
    ├── modules/
    │   └── auth/                  # auth.controller, auth.service, auth.repository, auth.routes, validate
    ├── types/
    │   └── express.d.ts           # Global Express.Request/Locals augmentation
    ├── jobs/                      # (currently empty — reserved for background/cron jobs)
    └── utils/                     # (currently empty — reserved for generic utilities)
```

Because every folder now lives inside `src/`, cross-folder imports are flat siblings (e.g. `src/index.ts` imports `./middleware/security`, and `src/middleware/errorHandler.middleware.ts` imports `../interfaces/error.interface`). Only the deeper nested files under `src/modules/**` reach further up (e.g. `src/modules/auth/controller/auth.controller.ts` imports `../../../helper/asyncHandler`).

There is no env-validation layer — every module that needs an environment variable reads `process.env.X` directly, with `.env` loaded once via `import 'dotenv/config'` as the very first import in `src/index.ts` (this ordering matters: it must run before any other imported module reads `process.env` at load time).

## Request lifecycle (`src/index.ts`)

```
import 'dotenv/config'            [loads .env before anything else runs]
new express app
  → applySecurityMiddlewares(app)   [helmet, cors, express.json()/urlencoded()]
  → GET /  health check
  → /uploads static file serving
  → /api → appRoutes                [auth, example modules]
  → responseMiddleware              [sends the response if a handler set res.locals.data;
                                      otherwise next() falls through to notFoundHandler]
  → notFoundHandler                 [Boom 404 for anything responseMiddleware didn't send]
  → globalErrorHandler              [Boom + Sequelize error normalization]
  → bootstrap(app, PORT)            [connects DB + Redis concurrently, then app.listen]
```

**Ordering is load-bearing here.** `responseMiddleware` must be mounted *before* `notFoundHandler`: it only sends a response when a route handler set `res.locals.data`/`message`, and calls `next()` otherwise. If `notFoundHandler` were mounted first, it would unconditionally 404 every request that reaches it via `next()` — including successful ones — shadowing every real route's response.

## Global helpers (`helper/`)

### `asyncHandler.ts` — `asyncHandler(fn)`
Wraps an async Express route handler so:
- a **rejected promise** is forwarded to `next(err)` automatically (no manual `try/catch` needed in every handler), and
- a **successful resolution** calls `next()` itself (unless the handler already sent a response via `res.headersSent`).

The second part matters because every controller in this codebase follows the convention "set `res.locals.data`/`message`, don't call `next()` yourself" — without `asyncHandler` calling `next()` on success, control would never reach `responseMiddleware` and the request would hang forever.

## Global middleware (`middleware/`)

### `security.ts` — `applySecurityMiddlewares(app)`
Applies, in order: `helmet()` (CSP enabled only in production), `cors()` (origin allow-list from `ALLOWED_ORIGINS`, rejecting with `Boom.forbidden` → proper `403` instead of a generic `500`), and `express.json()`/`express.urlencoded()`.

### `response.middleware.ts` — `responseMiddleware`
The single place that shapes every **successful** JSON response. Route handlers don't call `res.json()` directly — they set `res.locals.data` and (optionally) `res.locals.message`, then let `asyncHandler` call `next()`. This middleware:
- Skips (`next()`) if `res.headersSent`.
- Skips (`next()`) if neither `res.locals.data` nor `res.locals.message` was set — this is what lets truly unmatched routes still fall through to `notFoundHandler`.
- Otherwise wraps the payload as `{ meta: { status, message }, data }`, translating `message` via `../i18n/messages` using `req.lang` if set.

### `notFound.middleware.ts` — `notFoundHandler`
Forwards a `Boom.notFound` error (with method + URL) to `globalErrorHandler`. Must be mounted **after** all real routes and after `responseMiddleware` (see "Request lifecycle" above).

### `errorHandler.middleware.ts` — `globalErrorHandler` + helpers
The final Express error-handling middleware (4-arg signature). Normalizes errors into one response shape:
- `Boom` errors (`@hapi/boom`) → status/message from `err.output`.
- Sequelize errors (`isSequelizeError`/`mapSequelizeError`) → unique/FK/exclusion constraint violations become `409`, validation errors `400`, connection errors `503`, everything else Sequelize-shaped `400`.
- Anything else → `500 Internal Server Error`.

Also parses `err.stack` into structured `{ function, file, line, column }` (`parseStackTrace`) and includes it in the response body only when `NODE_ENV !== "production"` and the status is `>= 500`.

### `upload.middleware.ts` — `uploadSingleImage` / `uploadSingle`
Multer-based single-file upload middleware (default field name `"img"`), disk storage into the project-root `uploads/` folder (`path.join(__dirname, '../../uploads')` — two levels up from `src/middleware/`, since `uploads/` sits outside `src/`), filenames sanitized + timestamped, 5 MB limit, restricted to a `Set` of allowed MIME types (`jpeg`, `png`, `gif`, `webp`, `pdf`, `json`, `txt`). Wraps Multer's callback API so upload errors are forwarded via `next(err)` instead of thrown, and throws `Boom.badRequest` if the file is missing. Also exports `serveUploads` (`express.static`) mounted at `/uploads` in `src/index.ts`.

## Validation schemas (`schema/`)

Every Joi schema in the app lives here, separate from the generic `validate(schema)` middleware that consumes them (`src/modules/auth/validation/validate.ts`). Currently: `auth.schema.ts` (`registerSchema`, `loginSchema`).

## Shared interfaces (`interfaces/`)

### `response.interface.ts`
- `IResponseMeta` — `{ status, message }`.
- `IStandardResponseBody<T>` — `{ meta: IResponseMeta, data?: T }`.

### `error.interface.ts`
- `IErrorResponseBody` — `{ meta: IResponseMeta, error: IErrorDetails }`, where `IErrorDetails` carries the error `name`, optional Sequelize-style `errors[]`, and (non-production, 5xx only) the parsed stack `origin`.
- `IMappedSequelizeError` — the shape `mapSequelizeError` (in `errorHandler.middleware.ts`) returns.

### `user.interface.ts`
- `IUserAttributes` / `IUserCreationAttributes` — the `User` Sequelize model's attribute shape, shared with the auth module (`IAuthResponse.user` is `Omit<IUserAttributes, 'password'>`).

### `example.interface.ts`
- `IDummyUser` — the shape used by the example module's static demo data.

Both `response.middleware.ts` and `errorHandler.middleware.ts` build their payloads against the response/error contracts above, so success and error responses always share the same top-level envelope shape.

## Infrastructure connections (`config/`)

### `database.ts`
Builds a `Sequelize` instance from `process.env.DATABASE_URL` (query string stripped), configured for `postgres` with `ssl: { require: true, rejectUnauthorized: false }` — needed because managed Postgres providers like Aiven sign with a CA Node doesn't trust by default. Also registers a global `afterDefine` hook that overrides every model's `toJSON()` to strip `password`, so a stray `res.locals.data = someUser.toJSON()` can never leak a password hash in an API response. `connectDatabase()` retries up to 5 times (3s apart) before throwing; `syncDatabase()` runs `sequelize.sync({ alter: true })` only outside production. Also exports `isDev`.

### `redis.ts`
Creates a `redis` v4 client from `process.env.REDIS_URL`, with a bounded `reconnectStrategy` (gives up after 5 attempts) and a 10s `connectTimeout`, so an unreachable Redis host rejects instead of retrying forever. `connectRedis()` calls `.connect()`.

## App orchestration (`services/`)

### `bootstrap.ts` — `bootstrap(httpServer, port)`
Connects to Postgres and Redis concurrently (`Promise.all`), syncs models, initializes Socket.IO via `initSocket(httpServer)`, then starts the shared HTTP server with `httpServer.listen`. This is the only place `httpServer.listen` is called. If either connection fails: in production the process exits (`process.exit(1)`); in development the server still starts degraded (so `nodemon` keeps showing the error on reload instead of the whole loop dying).

## Real-Time WebSocket Architecture (`socket/` & `constant/socket.ts`)

- **Unified Server**: Both Express and Socket.IO share a single `http.Server` instance created in `src/index.ts`.
- **JWT Handshake Authentication**: `src/socket/handshake.ts` verifies incoming JWT tokens (from `auth.token`, query param `?token=`, or `Authorization` header), and re-resolves the user from the database via `resolveAuthenticatedUser` (`src/middleware/auth.middleware.ts`).
- **Periodic Revalidation**: Connected sockets are revalidated against the database every 5 minutes (`startPeriodicRevalidation`) to disconnect deactivated users mid-session.
- **Room-per-entity Pattern**: Every connected socket auto-joins its own `user:<id>` room upon connection.
- **Event Constants**: `SOCKET_EVENTS` and `SOCKET_ROOMS` in `src/constant/socket.ts` provide a single source of truth for event names and room IDs.
- **Emit Helpers**: `src/socket/index.ts` exports `emitToUser`, `emitToRoom`, `emitToAll`, and `getIo` for pushing real-time events from REST controllers or background jobs.
- **Feature Handlers**: Feature-specific event listeners live in `src/socket/handlers/` (e.g. `src/socket/handlers/example.ts`), registered on connection.

## Feature modules (`modules/`)

### `auth/`
`routes/auth.routes.ts` → `validate(schema)` (Joi, throws `Boom.badRequest` on failure) → `controller/auth.controller.ts` (`register`/`login`, wrapped in `asyncHandler`) → `service/auth.service.ts` (hashes/compares passwords with `bcryptjs`, throws `Boom.conflict`/`Boom.unauthorized`) → `repository/auth.repository.ts` (Sequelize queries against `User`). Joi schemas live in `schema/auth.schema.ts`, not inside this module. The service manually strips `password` from its return value via destructuring — redundant now that `config/database.ts`'s `afterDefine` hook does this globally, but harmless.

### `example/`
Demo/reference endpoints (`getExample`, `getUsers`/`createUser` against the real `User` model, `uploadFileExample` via `uploadSingle`, `triggerErrorExample` to demonstrate `Boom` → `globalErrorHandler` flow). `deleteExample` doesn't actually delete anything yet — it just returns a success message.

## Entry point (`src/index.ts`)

Loads `.env` (`import 'dotenv/config'`, first line), constructs the Express app, applies global security middleware, serves `/uploads`, defines a `GET /` health check, mounts `/api` routes, registers the three global tail middlewares in the order described above, then hands the app off to `bootstrap`.

## Environment variables (`.env.example`)

| Variable | Purpose |
|---|---|
| `PORT` | HTTP port (default `5000`) |
| `NODE_ENV` | Gates CSP in `security.ts`, sync behavior in `database.ts`, error verbosity in `errorHandler.middleware.ts` |
| `ALLOWED_ORIGINS` | Comma-separated CORS allow-list, or `*` (default) |
| `DATABASE_URL` | Postgres connection string, parsed by `config/database.ts` |
| `DB_POOL_MAX` / `DB_POOL_MIN` | Sequelize connection pool bounds (default `10`/`0`) |
| `REDIS_URL` | Redis/Valkey connection string, used by `config/redis.ts` |

None of these are validated up front — a missing `DATABASE_URL`/`REDIS_URL` will surface as a runtime connection error inside `bootstrap()` rather than an immediate startup failure.

## Known gaps

- **`deleteExample` is a no-op** — it responds with a success message but never calls `User.destroy(...)`.
- **No migrations** — schema changes rely on `sequelize.sync({ alter: true })` in dev; there's no `sequelize-cli` migrations folder, so production schema changes are manual.
- **`auth.service.ts`'s manual password stripping is now redundant** given the global `afterDefine` hook in `config/database.ts`, but left in place since it's harmless and makes the service's return contract self-evident without relying on the hook.
- **`constant/`, `jobs/`, `utils/` are empty** — reserved folders with no files yet.
- **No request logging** (e.g. `morgan`) is wired up.
- **No automated tests** exist yet for any module.
