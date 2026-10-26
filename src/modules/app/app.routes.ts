import { Router } from "express";
import {
  syncInstalledAppsHandler,
  getInstalledAppsHandler,
  getChildInstalledAppsHandler,
  uploadAppIconHandler,
  blockAppHandler,
} from "./app.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Child device uploads its full installed-apps list (child JWT)
router.post("/sync", authMiddleware, authorizeRoles([UserRoles.CHILD]), syncInstalledAppsHandler);

// Child device retrieves its own recorded installed apps (child JWT)
router.get("/", authMiddleware, authorizeRoles([UserRoles.CHILD]), getInstalledAppsHandler);

// Child device uploads an app icon as binary multipart/form-data (child JWT)
router.post("/icon", authMiddleware, authorizeRoles([UserRoles.CHILD]), uploadAppIconHandler);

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
