import { NotificationRepository } from "./notification.repository";
import { emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import {
  INotificationCreationAttributes,
  IGetNotificationsQuery,
  IGetNotificationsResponse,
  IMarkNotificationReadResponse,
  IMarkAllReadResponse,
  IUnreadCountResponse,
} from "../../interfaces/notification.interface";
import { NotificationInstance } from "../../models/Notification";

/**
 * Creates a notification in the database and broadcasts it in real-time
 * to the parent's connected socket room.
 */
export const dispatchNotification = async (
  payload: INotificationCreationAttributes,
): Promise<NotificationInstance> => {
  const notification = await NotificationRepository.createNotification(payload);

  // Broadcast to parent's private room
  emitToUser(
    payload.parentId,
    SOCKET_EVENTS.NOTIFICATION_RECEIVED,
    notification.toJSON(),
  );

  return notification;
};

/**
 * Retrieves paginated notifications for an authenticated parent.
 */
export const getNotifications = async (
  parentId: string,
  query: IGetNotificationsQuery = {},
): Promise<IGetNotificationsResponse> => {
  return NotificationRepository.getNotifications(parentId, query);
};

/**
 * Marks a single notification as read and emits real-time update.
 */
export const markNotificationAsRead = async (
  parentId: string,
  notificationId: string,
): Promise<IMarkNotificationReadResponse> => {
  const result = await NotificationRepository.markAsRead(parentId, notificationId);

  emitToUser(parentId, SOCKET_EVENTS.NOTIFICATION_READ, {
    id: notificationId,
    unreadCount: result.unreadCount,
    timestamp: new Date().toISOString(),
  });

  return result;
};

/**
 * Marks all notifications for a parent as read and emits real-time update.
 */
export const markAllNotificationsAsRead = async (
  parentId: string,
  childId?: string,
): Promise<IMarkAllReadResponse> => {
  const result = await NotificationRepository.markAllAsRead(parentId, childId);

  emitToUser(parentId, SOCKET_EVENTS.NOTIFICATIONS_ALL_READ, {
    childId: childId || null,
    unreadCount: result.unreadCount,
    affectedCount: result.affectedCount,
    timestamp: new Date().toISOString(),
  });

  return result;
};

/**
 * Returns unread counts (total, critical, warning) for the parent badge.
 */
export const getUnreadCounts = async (
  parentId: string,
  childId?: string,
): Promise<IUnreadCountResponse> => {
  return NotificationRepository.getUnreadCounts(parentId, childId);
};

/**
 * Deletes a notification.
 */
export const deleteNotification = async (
  parentId: string,
  notificationId: string,
): Promise<{ id: string; message: string }> => {
  return NotificationRepository.deleteNotification(parentId, notificationId);
};

export const NotificationService = {
  dispatchNotification,
  getNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  getUnreadCounts,
  deleteNotification,
};

export default NotificationService;

