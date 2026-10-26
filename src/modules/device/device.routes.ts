import { Router } from "express";
import {
  uploadDeviceProfileHandler,
  getDeviceProfileHandler,
  uploadDevicePermissionsHandler,
  getDevicePermissionsHandler,
  getChildDeviceProfileHandler,
  getChildPermissionsHandler,
  updateFcmTokenHandler,
} from "./device.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Child device registers or updates its FCM registration token (child JWT)
router.post(
  "/fcm-token",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateFcmTokenHandler,
);

// Child device uploads its live profile + permission snapshot (child JWT)
router.post(
  "/profile",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  uploadDeviceProfileHandler,
);

// Child device retrieves its own recorded profile (child JWT)
router.get("/profile", authMiddleware, authorizeRoles([UserRoles.CHILD]), getDeviceProfileHandler);

// Child device sends / updates its device permissions snapshot (child JWT)
router.post(
  "/permissions",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  uploadDevicePermissionsHandler,
);

// Child device retrieves its own recorded device permissions (child JWT)
router.get(
  "/permissions",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  getDevicePermissionsHandler,
);

// Parent reads a child's device profile + monitoring status (parent JWT)
router.get(
  "/:childId/profile",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildDeviceProfileHandler,
);

// Parent reads a child's device permissions + monitoring status (parent JWT)
router.get(
  "/:childId/permissions",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildPermissionsHandler,
);

export default router;
