import admin from "firebase-admin";
import Boom from "@hapi/boom";
import { logger } from "../config/logger";
import { DeviceProfile } from "../models/DeviceProfile";
import { emitToDevice } from "../socket";
import {
  PushNotificationPayload,
  SendToTokenResult,
  SendToMultipleResult,
  SendToTopicResult,
  TopicSubscriptionResult,
} from "../interfaces/firebase.interface";
import {
  expirationTimeFORANDROID,
  expirationTimeFORAPNS,
  DEFAULT_CLICK_ACTION,
} from "../constant/notification";

let firebaseApp: admin.app.App | null = null;
let messaging: admin.messaging.Messaging | null = null;

/**
 * Initializes the Firebase Admin SDK safely.
 * Returns true if successfully initialized, false if credentials are missing or invalid.
 */
export const initFirebase = (): boolean => {
  const credentialsBase64 =
    process.env.FIREBASE_CREDENTIALS || process.env["FIREBASE-CREDENTIALS"];

  if (!credentialsBase64) {
    logger.warn(
      "[Firebase] No service account configuration found in FIREBASE_CREDENTIALS. Push notifications disabled.",
    );
    return false;
  }

  try {
    const rawServiceAccount = JSON.parse(
      Buffer.from(credentialsBase64.trim(), "base64").toString("utf-8"),
    );

    const serviceAccount: admin.ServiceAccount = {
      projectId: rawServiceAccount.project_id,
      clientEmail: rawServiceAccount.client_email,
      privateKey: rawServiceAccount.private_key,
    };

    firebaseApp = admin.apps.length
      ? (admin.app() as admin.app.App)
      : admin.initializeApp({
          credential: admin.credential.cert(serviceAccount),
          projectId: serviceAccount.projectId,
        });

    messaging = firebaseApp.messaging();
    logger.info(
      { projectId: serviceAccount.projectId },
      "[Firebase] Push notification service initialized successfully",
    );
    return true;
  } catch (error) {
    logger.error({ err: error }, "[Firebase] Failed to initialize Firebase Admin SDK");
    return false;
  }
};

/**
 * Internal getter for the FCM Messaging client.
 */
export const getMessaging = (): admin.messaging.Messaging => {
  if (!messaging) {
    const initialized = initFirebase();
    if (!initialized || !messaging) {
      throw Boom.badRequest("[Firebase] Messaging not initialized. Check FIREBASE_CREDENTIALS.");
    }
  }
  return messaging;
};

/**
 * Retrieves the stored FCM registration token for a specific child device.
 */
export const getChildFcmToken = async (childId: string): Promise<string | null> => {
  const profile = await DeviceProfile.findOne({
    where: { childId },
    attributes: ["fcmToken"],
  });
  return (profile as any)?.fcmToken || null;
};

/**
 * Clears an invalid or unregistered FCM token from the database.
 */
export const invalidateChildFcmToken = async (childId: string): Promise<void> => {
  try {
    await DeviceProfile.update({ fcmToken: null }, { where: { childId } });
    logger.info({ childId }, "[Firebase] Invalidated expired child FCM token in database");
  } catch (err) {
    logger.error({ err, childId }, "[Firebase] Failed to clear invalid child FCM token");
  }
};

/**
 * Sends a visible notification push to a single FCM device token.
 */
export const sendToToken = async (
  token: string,
  payload: PushNotificationPayload,
): Promise<SendToTokenResult> => {
  try {
    const message: admin.messaging.Message = {
      token,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.imageUrl && { imageUrl: payload.imageUrl }),
      },
      data: payload.data,
      android: {
        priority: "high",
        notification: {
          sound: "default",
          clickAction: DEFAULT_CLICK_ACTION,
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
            badge: 1,
          },
        },
      },
    };

    const messageId = await getMessaging().send(message);
    return { success: true, messageId };
  } catch (error: any) {
    logger.error({ err: error, token }, "[Firebase] Failed to send push to token");
    return { success: false, error: error.message };
  }
};

/**
 * Sends multicast notifications to an array of device tokens.
 */
export const sendToMultipleTokens = async (
  tokens: string[],
  payload: PushNotificationPayload,
): Promise<SendToMultipleResult> => {
  if (!tokens || tokens.length === 0) {
    return { successCount: 0, failureCount: 0 };
  }

  try {
    const message: admin.messaging.MulticastMessage = {
      tokens,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.imageUrl && { imageUrl: payload.imageUrl }),
      },
      data: payload.data,
      android: {
        priority: "high",
        notification: {
          sound: "default",
          clickAction: DEFAULT_CLICK_ACTION,
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
            badge: 1,
          },
        },
      },
    };

    const response = await getMessaging().sendEachForMulticast(message);
    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
    };
  } catch (error) {
    logger.error({ err: error, totalTokens: tokens.length }, "[Firebase] Multicast send failed");
    return { successCount: 0, failureCount: tokens.length };
  }
};

/**
 * Sends a notification to all devices subscribed to an FCM topic.
 */
export const sendToTopic = async (
  topic: string,
  payload: PushNotificationPayload,
): Promise<SendToTopicResult> => {
  try {
    const message: admin.messaging.Message = {
      topic,
      notification: {
        title: payload.title,
        body: payload.body,
        ...(payload.imageUrl && { imageUrl: payload.imageUrl }),
      },
      data: payload.data,
      android: {
        priority: "high",
        notification: {
          sound: "default",
        },
      },
      apns: {
        payload: {
          aps: {
            sound: "default",
          },
        },
      },
    };

    const messageId = await getMessaging().send(message);
    return { success: true, messageId };
  } catch (error: any) {
    logger.error({ err: error, topic }, "[Firebase] Failed to send to topic");
    return { success: false, error: error.message };
  }
};

/**
 * Subscribes a list of registration tokens to an FCM topic.
 */
export const subscribeToTopic = async (
  tokens: string[],
  topic: string,
): Promise<TopicSubscriptionResult> => {
  try {
    const response = await getMessaging().subscribeToTopic(tokens, topic);
    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
    };
  } catch (error) {
    logger.error({ err: error, topic }, "[Firebase] Failed to subscribe to topic");
    return { successCount: 0, failureCount: tokens.length };
  }
};

/**
 * Unsubscribes a list of registration tokens from an FCM topic.
 */
export const unsubscribeFromTopic = async (
  tokens: string[],
  topic: string,
): Promise<TopicSubscriptionResult> => {
  try {
    const response = await getMessaging().unsubscribeFromTopic(tokens, topic);
    return {
      successCount: response.successCount,
      failureCount: response.failureCount,
    };
  } catch (error) {
    logger.error({ err: error, topic }, "[Firebase] Failed to unsubscribe from topic");
    return { successCount: 0, failureCount: tokens.length };
  }
};

/**
 * Sends a silent high-priority data push to wake up the Child App in the background.
 * Triggers parallel WebSocket emission if the child device is currently connected.
 */
export const sendDataPushToChild = async (
  childId: string,
  type: string,
  payload: Record<string, any> = {},
): Promise<void> => {
  // 1. Parallel Socket Bridge (Instant if app is foreground and connected)
  try {
    emitToDevice(childId, type, payload);
  } catch (error) {
    logger.debug({ err: error, childId, type }, "[Socket] Failed to emit data to child socket");
  }

  // 2. Fetch Child FCM Registration Token
  const token = await getChildFcmToken(childId);
  if (!token) {
    logger.debug({ childId, type }, "[Firebase] Child has no registered FCM token; data push skipped");
    return;
  }

  const message: admin.messaging.Message = {
    token,
    data: {
      type,
      payload: JSON.stringify(payload),
      timestamp: Date.now().toString(),
    },
    android: {
      priority: "high",
      ttl: expirationTimeFORANDROID,
    },
    apns: {
      headers: {
        "apns-priority": "10",
        "apns-push-type": "background",
        "apns-expiration": expirationTimeFORAPNS.toString(),
      },
      payload: {
        aps: {
          "content-available": 1, // Required to wake up iOS background handler
        },
      },
    },
  };

  try {
    const messageId = await getMessaging().send(message);
    logger.info({ childId, type, messageId }, `[Firebase] Sent silent data push to child`);
  } catch (error: any) {
    logger.error({ err: error, childId, type }, `[Firebase] Failed to send silent push to child`);
    if (
      error.code === "messaging/registration-token-not-registered" ||
      error.code === "messaging/invalid-registration-token"
    ) {
      await invalidateChildFcmToken(childId);
    }
  }
};

/**
 * Sends a visible user notification banner + sound to the Child App.
 * Triggers parallel WebSocket emission for real-time in-app banners.
 */
export const sendNotificationToChild = async (
  childId: string,
  title: string,
  body: string,
  type = "ALERT",
  payload: Record<string, any> = {},
  imageUrl?: string,
): Promise<void> => {
  // 1. Parallel Socket Bridge
  try {
    emitToDevice(childId, type, { title, body, ...payload });
  } catch (error) {
    logger.debug({ err: error, childId }, "[Socket] Failed to emit alert to child socket");
  }

  // 2. Fetch Child FCM Registration Token
  const token = await getChildFcmToken(childId);
  if (!token) {
    logger.debug({ childId }, "[Firebase] Child has no registered FCM token; notification skipped");
    return;
  }

  const result = await sendToToken(token, {
    title,
    body,
    imageUrl,
    data: {
      type,
      payload: JSON.stringify(payload),
    },
  });

  if (!result.success && result.error?.includes("registration-token-not-registered")) {
    await invalidateChildFcmToken(childId);
  }
};

/**
 * Broadcasts a visible notification push to an entire topic.
 */
export const sendNotificationPushToTopic = async (
  topic: string,
  title: string,
  body: string,
  type = "BROADCAST",
  payload: Record<string, any> = {},
  imageUrl?: string,
): Promise<void> => {
  await sendToTopic(topic, {
    title,
    body,
    imageUrl,
    data: {
      type,
      payload: JSON.stringify(payload),
    },
  });
};

export const FirebaseService = {
  initFirebase,
  getMessaging,
  getChildFcmToken,
  invalidateChildFcmToken,
  sendToToken,
  sendToMultipleTokens,
  sendToTopic,
  subscribeToTopic,
  unsubscribeFromTopic,
  sendDataPushToChild,
  sendNotificationToChild,
  sendNotificationPushToTopic,
};

export default FirebaseService;
