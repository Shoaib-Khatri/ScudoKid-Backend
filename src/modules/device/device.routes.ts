import { Router } from "express";
import {
  uploadDeviceProfileHandler,
  getDeviceProfileHandler,
  uploadDevicePermissionsHandler,
  getDevicePermissionsHandler,
  getChildDeviceProfileHandler,
  getChildPermissionsHandler,
} from "./device.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { childAuthMiddleware } from "../../middleware/child-auth.middleware";

const router = Router();

// Child device uploads its live profile + permission snapshot (child JWT)
router.post("/profile", childAuthMiddleware, uploadDeviceProfileHandler);

// Child device retrieves its own recorded profile (child JWT)
router.get("/profile", childAuthMiddleware, getDeviceProfileHandler);

// Child device sends / updates its device permissions snapshot (child JWT)
router.post("/permissions", childAuthMiddleware, uploadDevicePermissionsHandler);

// Child device retrieves its own recorded device permissions (child JWT)
router.get("/permissions", childAuthMiddleware, getDevicePermissionsHandler);

// Parent reads a child's device profile + monitoring status (parent JWT)
router.get("/:childId/profile", authMiddleware, getChildDeviceProfileHandler);

// Parent reads a child's device permissions + monitoring status (parent JWT)
router.get("/:childId/permissions", authMiddleware, getChildPermissionsHandler);

export default router;
