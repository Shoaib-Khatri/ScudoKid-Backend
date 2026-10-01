import { Router } from "express";
import {
  syncInstalledAppsHandler,
  getInstalledAppsHandler,
  getChildInstalledAppsHandler,
} from "./app.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { childAuthMiddleware } from "../../middleware/child-auth.middleware";

const router = Router();

// Child device uploads its full installed-apps list (child JWT)
router.post("/sync", childAuthMiddleware, syncInstalledAppsHandler);

// Child device retrieves its own recorded installed apps (child JWT)
router.get("/", childAuthMiddleware, getInstalledAppsHandler);

// Parent reads a child's installed apps (parent JWT)
router.get("/:childId", authMiddleware, getChildInstalledAppsHandler);

export default router;
