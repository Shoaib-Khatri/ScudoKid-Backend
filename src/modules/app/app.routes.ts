import { Router } from "express";
import {
  syncInstalledAppsHandler,
  getInstalledAppsHandler,
  getChildInstalledAppsHandler,
} from "./app.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Child device uploads its full installed-apps list (child JWT)
router.post("/sync", authMiddleware, authorizeRoles([UserRoles.CHILD]), syncInstalledAppsHandler);

// Child device retrieves its own recorded installed apps (child JWT)
router.get("/", authMiddleware, authorizeRoles([UserRoles.CHILD]), getInstalledAppsHandler);

// Parent reads a child's installed apps (parent JWT)
router.get("/:childId", authMiddleware, authorizeRoles([UserRoles.PARENT]), getChildInstalledAppsHandler);

export default router;

