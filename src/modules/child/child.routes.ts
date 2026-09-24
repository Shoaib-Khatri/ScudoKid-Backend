import { Router } from "express";
import {
  uploadDeviceProfileHandler,
  getChildDeviceProfileHandler,
} from "./child.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { childAuthMiddleware } from "../../middleware/child-auth.middleware";

const router = Router();

// Child device uploads its live profile + permission snapshot (child JWT)
router.post("/device/profile", childAuthMiddleware, uploadDeviceProfileHandler);

// Parent reads a child's device profile + monitoring status (parent JWT)
router.get("/:childId/profile", authMiddleware, getChildDeviceProfileHandler);

export default router;