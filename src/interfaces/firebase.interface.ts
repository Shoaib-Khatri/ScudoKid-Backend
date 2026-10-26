export interface PushNotificationPayload {
  title?: string;
  body?: string;
  imageUrl?: string;
  data?: Record<string, string>;
}

export interface SendToTokenResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface SendToMultipleResult {
  successCount: number;
  failureCount: number;
}

export interface SendToTopicResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface TopicSubscriptionResult {
  successCount: number;
  failureCount: number;
}
