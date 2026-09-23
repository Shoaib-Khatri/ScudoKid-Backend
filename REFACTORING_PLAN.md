# ScudoKid Backend — Code Quality Refactoring Plan

Goal: make the codebase clean/readable and reduce code duplication. Full pass across Phases 0–4.

Confirmed decisions:
- **Scope:** all Phases 0–4 in one pass.
- **Tooling:** add Prettier + ESLint.
- **Roadmap code:** keep Firebase exports, socket emit helpers (`emitToRoom`/`emitToAll`/`getIo`), and `src/socket/handlers/example.ts`.
- **Response shape:** keep `message` inside `data`; no API shape change (only reduce `res.locals` boilerplate). No `openapi.spec.json` data-shape edits required.

Verify after each phase: `npx tsc --noEmit`, `npm run build`. Final: runtime smoke test.

---

## Phase 0 — Tooling

- Add devDeps: `prettier@^3`, `eslint@^9`, `typescript-eslint`, `eslint-config-prettier`.
- `.prettierrc.json`: 2-space indent, `semi: true`, `singleQuote: false`, `trailingComma: "all"`, `printWidth: 100`.
- `.prettierignore`: `dist`, `node_modules`, `uploads`.
- `eslint.config.mjs` (flat config): `typescript-eslint` recommended rules only; `@typescript-eslint/no-explicit-any` to `warn`; no style rules (delegated to Prettier); wire `eslint-config-prettier` to disable conflicting rules.
- `package.json` scripts:
  - `"lint": "eslint src"`
  - `"format": "prettier --write src"`

---

## Phase 1 — Safe cleanup (no behavior change except noted)

1. **Typed `req.user`**
   - `src/types/express.d.ts`: add `user?: import("../middleware/auth.middleware").IAuthenticatedUser` to `Express.Request` (keep existing `Locals` augmentation).
   - Replace 8× `(req as any).user?.id` in `auth.controller.ts` (73, 86), `onboarding.controller.ts` (12, 34, 55, 66, 85), `pairing.controller.ts` (49).
   - Simplify the `req as unknown as { user: IAuthenticatedUser }` cast in `src/middleware/auth.middleware.ts:65`.

2. **One response helper**
   - New `src/helpers/response.ts`:
     ```ts
     export const respond = (
       res: Response,
       result: { message?: string; [key: string]: unknown },
       status = 200,
     ): void => {
       res.locals.data = result;
       res.locals.message = result.message;
       res.statusCode = status;
     };
     ```
   - Refactor all 14 controller handlers (auth ×6, onboarding ×5, pairing ×3) to use it. Keep `message` in `data` (no shape change).

3. **Delete dead code** (verify none are imported first):
   - `src/modules/auth/validate.ts`: remove legacy `validate()` middleware and `default` export; keep `AuthValidator` (rename file to `auth.validator.ts` in Phase 3).
   - `src/middleware/upload.middleware.ts`: remove unused `uploadSingleImage` / `uploadSingle`.
   - `src/middleware/logger.middleware.ts`: delete shim; import `httpLogger` from `config/logger` in `src/index.ts`.
   - `src/constant/socket.ts`: remove `SocketEvents` alias.
   - `src/modules/onboarding/onboarding.repository.ts`: remove never-called `findChildrenByParent`.
   - Interfaces: remove dangling `IAuthResponse.resetToken` (`auth.interface.ts`), `ISetNewPasswordPayload.userId` (`auth.interface.ts` + its optional field in `auth.schema.ts`).
   - Keep (roadmap): `firebaseAuth`/`firebaseMessaging`, `emitToRoom`/`emitToAll`/`getIo`, `handlers/example.ts`.

4. **Centralize constants**
   - `src/config/env.ts`: `isDev`, `JWT_SECRET` (throw if missing in production instead of hardcoded fallback), `JWT_EXPIRES_IN`, `OTP_EXPIRY_MINUTES`, `BCRYPT_SALT_ROUNDS`, `FALLBACK_OTP` (env-only, no hardcoded backdoor). Consume in `database.ts` (drop local `isDev`), `logger.ts`, `constant/validation.ts` (drop `VALIDATION_DEBUG`), `errorHandler.middleware.ts`, `helpers/auth.ts`, `email.service.ts`.
   - `src/constant/pairing.ts`: `PAIRING_CHARSET`, `PAIRING_CODE_LENGTH = 6`, `PAIRING_CODE_TTL_MS` + derived `PAIRING_CODE_TTL_SECONDS`, `PAIRING_SESSION_TTL_SECONDS` (derived from MS — removes the `600` defined in 3 places), `CHILD_DEVICE_TOKEN_TTL = "365d"`, `PAIRING_SESSION_PURPOSE`, `CHILD_DEVICE_SESSION_PURPOSE`. Move from `helpers/pairing.ts`; update `pairing.service.ts` (drop private `PAIRING_SESSION_TTL_SECONDS`) and `onboarding.service.ts`.
   - `src/constant/role.ts`: `DEFAULT_ROLE = "parent"` + `roleNameOf(user)` helper → used by `helpers/auth.ts:152`, `auth.service.ts:37`, `auth.middleware.ts:37`.
   - `src/constant/onboarding.ts`: `ONBOARDING_STEP = { PARENT: 1, CHILD: 2, COMPLETE: 3 }`; use in `onboarding.service.ts:78`, `User` model default, onboarding flow.
   - `src/constant/socket.ts`: add `SOCKET_EVENTS.PAIRING_STARTED`, `PAIRING_SUCCESS`, `DEVICE_UNPAIRED`; reference in `pairing.service.ts` (remove hardcoded `"child:pairing_started"` etc.).
   - `src/middleware/upload.middleware.ts`: export `UPLOAD_FIELD_NAME = "image"` and `UPLOAD_URL_PREFIX = "/uploads"`; use in `validate.middleware.ts:281,320` and `index.ts:26`.

5. **Joi field factories**
   - New `src/schema/fields.ts`: `emailField`, `passwordField(min = 6, max = 128)`, `phoneField`, `pairingCodeField`, `nameField`.
   - Refactor `auth.schema.ts` (email ×3, password ×3), `onboarding.schema.ts` (phone regex ×2), `pairing.schema.ts` (code ×2).

---

## Phase 2 — De-duplicate domain logic

1. **Shared auth core**
   - `helpers/auth.ts`: add `authenticateToken(rawToken)` = verify + `resolveAuthenticatedUser(body)`.
   - Use in `auth.middleware.ts` and `socket/handshake.ts` (each transport keeps its own error mapping).
2. **Repository consolidation**
   - New `src/repositories/user.repository.ts`: `findUserById(id)`, `findUserWithRoleById(id)` (the Role-include variant), `findUserOrThrow(id)`.
   - `auth.repository.ts` and `onboarding.repository.ts` delegate to it; delete onboarding's divergent `findUserById`.
   - `src/repositories/child.repository.ts` (or onto onboarding.repository): `findChildForParentOrThrow(parentId, childId)` returning the child or a 404; replaces 3 copies in `onboarding.service.ts` (getChild / regenerate) and `pairing.service.ts` (unpair).
3. **`pairing.service.ts`**
   - Extract `resolveCodeForPairing(code)` wrapping the identical 5-step guard in `initiatePairing`/`confirmPairing` (normalize → find → notFound → isLinked → expired).
   - Extract `signChildDeviceToken(child)` (the `"365d"` JWT).
   - Extract `emitPairingStarted`, `emitPairingSuccess`, `emitDeviceUnpaired` payload builders.
   - Move inline return types to `IPairingConfirmResponse` / `IUnpairResponse`.
4. **`interfaces/pairing.interface.ts`** — move existing pairing types (`IPairingCodeResponse`, `IPairingInitiatePayload`, `IPairingInitiateResponse`, `IPairingConfirmPayload`, plus new response types) out of `onboarding.interface.ts`; update imports.
5. **`onboarding.service.ts`**
   - `getOrCreateChildPairingCode(child)` (reuse-or-regenerate logic).
   - `buildPairingCodeResponse(child, parentId, code, expiresAt)` collapsing the duplicated QR-payload + response blocks in `getChildPairingDetails` and `regenerateChildPairingCode`.
   - Use `toSafeUser` everywhere; drop `(x as any).toJSON()` casts (global `afterDefine` hook already strips `password`).
6. **`helpers/time.ts`**
   - `isExpired(expiresAt?, fallback=true?)` and `remainingSeconds(expiresAt?)`.
   - Replace `isSessionExpired` (rename; fix polarity confusion in `validate.ts` ensureOtpNotExpired) and `isPairingCodeExpired` / `getRemainingSeconds`.

---

## Phase 3 — Structural

1. **Split `helpers/auth.ts`**
   - New: `helpers/password.ts` (hash/compare), `helpers/jwt.ts` (sign/verify/token helpers), `helpers/otp.ts` (generate/validate/OTP session), `helpers/clientInfo.ts` (extractClientInfo + UA sniffing table).
   - Keep `helpers/auth.ts` as a named-export barrel so existing imports continue to work.
   - Move OTP-email orchestration out (`services/otp.service.ts` or `helpers/otp.ts`) and switch `console.error` → pino logger (drop emoji prefixes).
2. **Slim `validate.middleware.ts` (currently 332 lines)**
   - Extract index building → `middleware/validation/index-builder.ts`.
   - Extract `matchSchema(method, path)` (static → segment-bucketed dynamic → catch-all).
   - Extract `applyValidatedValues(req, method, value)`.
   - Rename `withGetDefaults` → `withPaginationDefaults`; fix the obtuse `req.originalUrl || (req.baseUrl || "") + req.path` expression.
3. **`errorHandler.middleware.ts`**
   - Single `SEQUELIZE_ERROR_CLASSES` table + one `mapConstraintItems(err.errors)` helper (remove duplicated item mapping).
   - `DEFAULT_ERROR = { statusCode: 500, message: "Internal Server Error" }` const.
   - Extract `buildErrorResponse(...)`; remove redundant `(err as any).errors` cast and nested ternaries.
4. **Export hygiene**
   - Remove unused `default`-object exports: `helpers/auth.ts:213-227`, `auth.service.ts:164`, `auth.repository.ts:138`, `AuthValidator` default, socket default object. Named-only imports everywhere.
5. **Logging + startup**
   - Route `console.log/error` in `database.ts`, `redis.ts`, `bootstrap.ts`, `seed.ts`, `socket/index.ts` through pino.
   - `bootstrap.ts`: extract `startServer(message)` to remove the duplicate `listen` block.
   - `index.ts`: fix Urdu comment (`// 4. ... sab routes yahan se mount hoti hain`), dedupe step numbers (`// 2.` ×2, `// 4.` ×2).
6. **Optional / low priority**
   - Generic model factory to shrink the 4 identical `defineX = (sequelizeInstance = sequelize) => ...; export const X = defineX(sequelize)` files in `models/*.ts` (only if it stays clean; Sequelize typing makes this fiddly).

---

## Phase 4 — Apply tooling + verify

1. `npm run format` — normalize the whole `src/` tree to Prettier.
2. `npm run lint` — fix warnings grounded in the configured rules (mainly aimed at remaining `as any`).
3. Verifications:
   - `npx tsc --noEmit`
   - `npm run build`
   - `npm run start` smoke test:
     - register → verify-otp → login
     - onboarding step-1 → step-2 → get device → regenerate-code
     - pairing initiate (returns `pairingToken`) → confirm → unpair
     - socket `child:pairing_started` still emits on initiate
     - `/openapi.json` and `/docs` still serve (no data-shape spec edits needed)