export type NotificationType =
  | "LOW_BATTERY"
  | "WEBSITE_BLOCKED"
  | "CATEGORY_BLOCKED"
  | "APP_BLOCKED"
  | "NEW_APP_INSTALLED"
  | "SCREEN_TIME_LIMIT"
  | "SCREEN_TIME_REQUEST"
  | "DEVICE_LOCKED"
  | "DEVICE_OFFLINE"
  | "PAIRING"
  | "SYSTEM";

export type NotificationSeverity = "info" | "warning" | "critical";

export interface INotificationAttributes {
  id: string;
  parentId: string;
  childId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  severity: NotificationSeverity;
  data?: Record<string, any> | null;
  isRead: boolean;
  readAt?: Date | string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface INotificationCreationAttributes {
  id?: string;
  parentId: string;
  childId?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  severity?: NotificationSeverity;
  data?: Record<string, any> | null;
  isRead?: boolean;
  readAt?: Date | string | null;
}

export interface IGetNotificationsQuery {
  page?: number;
  limit?: number;
  childId?: string;
  isRead?: boolean;
  severity?: NotificationSeverity;
  type?: NotificationType;
}

export interface INotificationItem extends INotificationAttributes {
  child?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

export interface IGetNotificationsResponse {
  total: number;
  unreadCount: number;
  page: number;
  limit: number;
  totalPages: number;
  notifications: INotificationItem[];
  message: string;
}

export interface IMarkNotificationReadResponse {
  id: string;
  isRead: boolean;
  readAt: Date | string;
  unreadCount: number;
  message: string;
}

export interface IMarkAllReadResponse {
  affectedCount: number;
  unreadCount: number;
  message: string;
}

export interface IUnreadCountResponse {
  unreadCount: number;
  criticalCount: number;
  warningCount: number;
  message: string;
}
