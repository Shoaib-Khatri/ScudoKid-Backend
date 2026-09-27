import { Router } from "express";
import {
  getAllChildrenHandler,
  getChildByIdHandler,
  uploadDeviceProfileHandler,
  getChildDeviceProfileHandler,
} from "./child.controller";
import { authMiddleware } from "../../middleware/auth.middleware";
import { childAuthMiddleware } from "../../middleware/child-auth.middleware";

const router = Router();

// Parent reads all registered children with complete info, telemetry & monitoring status (parent JWT)
router.get("/all", authMiddleware, getAllChildrenHandler);

// Child device uploads its live profile + permission snapshot (child JWT)
router.post("/device/profile", childAuthMiddleware, uploadDeviceProfileHandler);

// Parent reads a child's device profile + monitoring status (parent JWT)
router.get("/:childId/profile", authMiddleware, getChildDeviceProfileHandler);

// Parent reads a specific child's complete info (parent JWT)
router.get("/:childId", authMiddleware, getChildByIdHandler);

export default router;
