import { Router } from "express";
import {
  getNotificationsHandler,
  getUnreadCountsHandler,
  markNotificationAsReadHandler,
  markAllNotificationsAsReadHandler,
  deleteNotificationHandler,
} from "./notification.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Parent retrieves paginated notifications and alerts (parent JWT)
router.get(
  "/",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getNotificationsHandler,
);

// Parent retrieves unread notification count badge (parent JWT)
router.get(
  "/unread-count",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getUnreadCountsHandler,
);

// Parent marks all notifications as read (supports both PATCH and PUT)
router.patch(
  "/read-all",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  markAllNotificationsAsReadHandler,
);
router.put(
  "/read-all",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  markAllNotificationsAsReadHandler,
);

// Parent marks a single notification as read (supports both PATCH and PUT)
router.patch(
  "/:id/read",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  markNotificationAsReadHandler,
);
router.put(
  "/:id/read",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  markNotificationAsReadHandler,
);

// Parent deletes a notification (parent JWT)
router.delete(
  "/:id",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  deleteNotificationHandler,
);

export default router;

