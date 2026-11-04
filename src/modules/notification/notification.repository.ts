import Boom from "@hapi/boom";
import { Notification, NotificationInstance } from "../../models/Notification";
import { Child } from "../../models/Child";
import {
  INotificationCreationAttributes,
  IGetNotificationsQuery,
  IGetNotificationsResponse,
  IMarkNotificationReadResponse,
  IMarkAllReadResponse,
  IUnreadCountResponse,
  INotificationItem,
} from "../../interfaces/notification.interface";

export const createNotification = async (
  payload: INotificationCreationAttributes,
): Promise<NotificationInstance> => {
  const instance = await Notification.create({
    parentId: payload.parentId,
    childId: payload.childId || null,
    type: payload.type,
    title: payload.title,
    message: payload.message,
    severity: payload.severity || "info",
    data: payload.data || null,
    isRead: payload.isRead || false,
    readAt: payload.readAt || null,
  });

  return (await Notification.findByPk(instance.id, {
    include: [
      {
        model: Child,
        as: "child",
        attributes: ["id", "name", "image"],
      },
    ],
  })) as NotificationInstance;
};

export const getNotifications = async (
  parentId: string,
  query: IGetNotificationsQuery = {},
): Promise<IGetNotificationsResponse> => {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const offset = (page - 1) * limit;

  const where: any = { parentId };

  if (query.childId) {
    where.childId = query.childId;
  }
  if (query.isRead !== undefined) {
    where.isRead = String(query.isRead) === "true";
  }
  if (query.severity) {
    where.severity = query.severity;
  }
  if (query.type) {
    where.type = query.type;
  }

  const [{ count: total, rows }, unreadCount] = await Promise.all([
    Notification.findAndCountAll({
      where,
      include: [
        {
          model: Child,
          as: "child",
          attributes: ["id", "name", "image"],
        },
      ],
      order: [["createdAt", "DESC"]],
      limit,
      offset,
    }),
    Notification.count({
      where: {
        parentId,
        isRead: false,
        ...(query.childId ? { childId: query.childId } : {}),
      },
    }),
  ]);

  const notifications: INotificationItem[] = rows.map((r) => r.toJSON() as INotificationItem);

  return {
    total,
    unreadCount,
    page,
    limit,
    totalPages: Math.ceil(total / limit) || 1,
    notifications,
    message: notifications.length > 0
      ? "Notifications retrieved successfully."
      : "No notifications found.",
  };
};

export const markAsRead = async (
  parentId: string,
  notificationId: string,
): Promise<IMarkNotificationReadResponse> => {
  const notification = await Notification.findOne({
    where: { id: notificationId, parentId },
  });

  if (!notification) {
    throw Boom.notFound("Notification not found.");
  }

  const now = new Date();
  if (!notification.isRead) {
    await notification.update({ isRead: true, readAt: now });
  }

  const unreadCount = await Notification.count({
    where: { parentId, isRead: false },
  });

  return {
    id: notification.id,
    isRead: true,
    readAt: notification.readAt || now,
    unreadCount,
    message: "Notification marked as read.",
  };
};

export const markAllAsRead = async (
  parentId: string,
  childId?: string,
): Promise<IMarkAllReadResponse> => {
  const where: any = { parentId, isRead: false };
  if (childId) {
    where.childId = childId;
  }

  const [affectedCount] = await Notification.update(
    { isRead: true, readAt: new Date() },
    { where },
  );

  const unreadCount = await Notification.count({
    where: { parentId, isRead: false },
  });

  return {
    affectedCount,
    unreadCount,
    message: affectedCount > 0
      ? `Marked ${affectedCount} notifications as read.`
      : "All notifications are already marked as read.",
  };
};

export const getUnreadCounts = async (
  parentId: string,
  childId?: string,
): Promise<IUnreadCountResponse> => {
  const baseWhere: any = { parentId, isRead: false };
  if (childId) {
    baseWhere.childId = childId;
  }

  const [unreadCount, criticalCount, warningCount] = await Promise.all([
    Notification.count({ where: baseWhere }),
    Notification.count({ where: { ...baseWhere, severity: "critical" } }),
    Notification.count({ where: { ...baseWhere, severity: "warning" } }),
  ]);

  return {
    unreadCount,
    criticalCount,
    warningCount,
    message: "Unread notification counts retrieved successfully.",
  };
};

export const deleteNotification = async (
  parentId: string,
  notificationId: string,
): Promise<{ id: string; message: string }> => {
  const notification = await Notification.findOne({
    where: { id: notificationId, parentId },
  });

  if (!notification) {
    throw Boom.notFound("Notification not found.");
  }

  await notification.destroy();

  return {
    id: notificationId,
    message: "Notification deleted successfully.",
  };
};

export const NotificationRepository = {
  createNotification,
  getNotifications,
  markAsRead,
  markAllAsRead,
  getUnreadCounts,
  deleteNotification,
};

export default NotificationRepository;
