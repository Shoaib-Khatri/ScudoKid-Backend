import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { NotificationService } from "./notification.service";
import { IGetNotificationsQuery } from "../../interfaces/notification.interface";

// Parent retrieves paginated notifications and alerts
export const getNotificationsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const query: IGetNotificationsQuery = {
      page: req.query.page ? Number(req.query.page) : undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
      childId: req.query.childId as string | undefined,
      isRead: req.query.isRead !== undefined ? String(req.query.isRead) === "true" : undefined,
      severity: req.query.severity as any,
      type: req.query.type as any,
    };

    const result = await NotificationService.getNotifications(parentId, query);

    respond(res, result, 200);
  },
);

// Parent retrieves unread notification counts for badge counters
export const getUnreadCountsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const childId = req.query.childId as string | undefined;

    const result = await NotificationService.getUnreadCounts(parentId, childId);

    respond(res, result, 200);
  },
);

// Parent marks a single notification as read
export const markNotificationAsReadHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { id } = req.params;

    const result = await NotificationService.markNotificationAsRead(parentId, id);

    respond(res, result, 200);
  },
);

// Parent marks all notifications (or all notifications for a specific child) as read
export const markAllNotificationsAsReadHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const childId = (req.body?.childId || req.query?.childId) as string | undefined;

    const result = await NotificationService.markAllNotificationsAsRead(parentId, childId);

    respond(res, result, 200);
  },
);

// Parent deletes a notification
export const deleteNotificationHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { id } = req.params;

    const result = await NotificationService.deleteNotification(parentId, id);

    respond(res, result, 200);
  },
);

