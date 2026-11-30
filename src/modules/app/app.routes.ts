import { Router } from "express";
import {
  syncInstalledAppsHandler,
  getInstalledAppsHandler,
  getChildInstalledAppsHandler,
  uploadAppIconHandler,
  blockAppHandler,
  recordForegroundAppHandler,
  syncAppUsageHandler,
  getChildAppUsageHandler,
  getChildAppUsageHistoryHandler,
  getCurrentOpenAppHandler,
} from "./app.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// TODO: HANDLE APP INSTALL, UNINSTALL, WITH ALERTS AND UNINSTALL BLOCKAGE, ALSO IF UNISTALL SO PARENT STILL GOT AN APP WITH UNINSTALLED STATUS AND TIMESTAMP

// Child device uploads its full installed-apps list (child JWT)
router.post("/sync", authMiddleware, authorizeRoles([UserRoles.CHILD]), syncInstalledAppsHandler);

// Child device reports foreground app opened/switched/closed (child JWT)
router.post("/foreground", authMiddleware, authorizeRoles([UserRoles.CHILD]), recordForegroundAppHandler);

// Child device syncs cumulative app usage records (child JWT)
router.post("/usage", authMiddleware, authorizeRoles([UserRoles.CHILD]), syncAppUsageHandler);

// Child device retrieves its own recorded installed apps (child JWT)
router.get("/", authMiddleware, authorizeRoles([UserRoles.CHILD]), getInstalledAppsHandler);

// Child device uploads an app icon as binary multipart/form-data (child JWT)
router.post("/icon", authMiddleware, authorizeRoles([UserRoles.CHILD]), uploadAppIconHandler);

// Parent retrieves daily app usage breakdown for a child (parent JWT)
router.get(
  "/:childId/usage",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildAppUsageHandler,
);

// Parent retrieves 7-day (configurable) usage history for a specific app (parent JWT)
router.get(
  "/:childId/usage/history",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildAppUsageHistoryHandler,
);

// Parent checks which app is currently open in the foreground (parent JWT)
router.get(
  "/:childId/current",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getCurrentOpenAppHandler,
);

// Parent remotely blocks or unblocks an app on a child's device (parent JWT)
router.patch(
  "/:childId/block",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  blockAppHandler,
);

// Parent reads a child's installed apps (parent JWT)
router.get(
  "/:childId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildInstalledAppsHandler,
);

export default router;
