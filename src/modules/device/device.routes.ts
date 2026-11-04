import { Router } from "express";
import {
  uploadDeviceProfileHandler,
  updateDeviceOnlineStatusHandler,
  updateDeviceBatteryHandler,
  getDeviceProfileHandler,
  uploadDevicePermissionsHandler,
  getDevicePermissionsHandler,
  getChildDeviceProfileHandler,
  getChildPermissionsHandler,
  updateFcmTokenHandler,
} from "./device.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// TODO: HANDLE DEVICE ONLINE AND OFFLINE WITH ALERTS, ALSO IF DEVICE IS ONLINE SO PARENT STILL GOT AN DEVICE WITH ONLINE STATUS AND TIMESTAMP
// TODO: ADD ISWAKEDUP BOOLEAN SO PARENT CAN KNOW IF CHILD IS USING THE PHONE OR NOT, ALSO HANDLE IT THROUGH SILENT PUSH OR SOCKET, IT IS JUST TO KNOW WHETHER CHILD IS USING THE PHONE OR NOT
// Child device registers or updates its FCM registration token (child JWT)
router.post("/fcm-token", authMiddleware, authorizeRoles([UserRoles.CHILD]), updateFcmTokenHandler);

// Child device reports its real-time internet / online connectivity status (child JWT)
// Supports both PUT and PATCH, and both /online-status and /online
router.put(
  "/online-status",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceOnlineStatusHandler,
);
router.patch(
  "/online-status",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceOnlineStatusHandler,
);
router.put(
  "/online",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceOnlineStatusHandler,
);
router.patch(
  "/online",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceOnlineStatusHandler,
);

// Child device reports its real-time battery level and charging status (child JWT)
// Supports both PUT and PATCH
router.put(
  "/battery",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceBatteryHandler,
);
router.patch(
  "/battery",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  updateDeviceBatteryHandler,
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
