import { Router } from "express";
import {
  getScreenTimeSummaryHandler,
  setScreenTimeLimitHandler,
  grantBonusTimeHandler,
  getRoutinesHandler,
  createRoutineHandler,
  updateRoutineHandler,
  deleteRoutineHandler,
  getChildRequestsHandler,
  resolveTimeRequestHandler,
  submitTimeRequestHandler,
  syncTelemetryHandler,
  getChildStatusHandler,
} from "./screenTime.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// ==================== CHILD DEVICE ROUTES ====================
// These specific routes must precede "/:childId" to avoid Express param collision

// Child device submits extra screen time request (Child JWT)
router.post(
  "/request",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  submitTimeRequestHandler,
);

// Child device syncs real-time screen time & unlock telemetry (Child JWT)
router.post(
  "/telemetry",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  syncTelemetryHandler,
);

// Child device fetches its own live screen time status (Child JWT)
router.get(
  "/status",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  getChildStatusHandler,
);

// ==================== PARENT ROUTES ====================

// Parent gets child screen time summary (Parent JWT)
router.get(
  "/:childId/summary",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getScreenTimeSummaryHandler,
);

// Parent configures daily & weekend screen time limits (Parent JWT)
router.post(
  "/:childId/limit",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  setScreenTimeLimitHandler,
);

// Parent grants bonus minutes or allows continue usage today (Parent JWT)
router.post(
  "/:childId/bonus",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  grantBonusTimeHandler,
);

// Parent lists routines (Bedtime, School Time, etc.) (Parent JWT)
router.get(
  "/:childId/routines",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getRoutinesHandler,
);

// Parent creates a routine (Parent JWT)
router.post(
  "/:childId/routines",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  createRoutineHandler,
);

// Parent updates a routine (Parent JWT)
router.patch(
  "/:childId/routines/:routineId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  updateRoutineHandler,
);

// Parent deletes a routine (Parent JWT)
router.delete(
  "/:childId/routines/:routineId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  deleteRoutineHandler,
);

// Parent lists child's time requests (Parent JWT)
router.get(
  "/:childId/requests",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildRequestsHandler,
);

// Parent resolves (accepts/rejects) a time request (Parent JWT)
router.patch(
  "/:childId/requests/:requestId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  resolveTimeRequestHandler,
);

export default router;

