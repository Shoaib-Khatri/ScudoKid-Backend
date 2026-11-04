import { Socket, Server as SocketServer } from "socket.io";
import { emitToUser } from "../index";
import { SOCKET_EVENTS, SOCKET_ROOMS } from "../../constant/socket";
import { SocketUser, SocketChild } from "../handshake";
import { Child } from "../../models/Child";
import { DeviceService } from "../../modules/device/device.service";
import { EmergencyService } from "../../modules/emergency/emergency.service";
import {
  IDeviceProfileUploadPayload,
  IDeviceOnlineStatusUploadPayload,
  IDeviceBatteryUploadPayload,
} from "../../interfaces/device.interface";

type AckResponse = (res: { success: boolean; data?: unknown; error?: string }) => void;

export const emitDevicePermissionsUpdated = (
  parentId: string,
  payload: {
    childId: string;
    permissions: unknown;
    monitoring: unknown;
    lastCapturedAt?: Date | string | null;
  },
): void => {
  if (!parentId) return;
  emitToUser(parentId, SOCKET_EVENTS.PERMISSIONS_UPDATED, payload);
};

export const emitDeviceProfileUpdated = (
  parentId: string,
  payload: {
    childId: string;
    lastCapturedAt?: Date | string | null;
  },
): void => {
  if (!parentId) return;
  emitToUser(parentId, SOCKET_EVENTS.DEVICE_PROFILE_UPDATED, payload);
};

export const registerDeviceSocketHandlers = (_io: SocketServer, socket: Socket): void => {
  const user = socket.data.user as SocketUser | undefined;
  const child = socket.data.child as SocketChild | undefined;

  if (user) {
    // Real-time ping/heartbeat from a parent/user connection
    socket.on(
      "device:ping",
      (
        payload: { childId?: string; timestamp?: string },
        ack?: (res: { success: boolean; receivedAt: string; data?: unknown }) => void,
      ) => {
        const now = new Date().toISOString();
        ack?.({
          success: true,
          receivedAt: now,
          data: {
            userId: user.id,
            childId: payload?.childId,
          },
        });
      },
    );

    // Join a specific child's device room for live monitoring
    socket.on(
      "device:join",
      async (
        payload: { childId: string },
        ack?: (res: { success: boolean; room?: string; error?: string }) => void,
      ) => {
        const childId = payload?.childId;
        if (!childId) {
          ack?.({ success: false, error: "childId is required" });
          return;
        }

        const childRecord = await Child.findByPk(childId);
        const isOwner = childRecord?.parentId === user.id;
        const isAdmin = user.role === "admin";

        if (!childRecord || (!isOwner && !isAdmin)) {
          ack?.({ success: false, error: "Not authorized to join this device room" });
          return;
        }

        const room = SOCKET_ROOMS.device(childId);
        socket.join(room);
        ack?.({ success: true, room });
      },
    );
  }

  if (child) {
    // Live current-status report from the child device itself
    socket.on(
      "device:telemetry",
      async (payload: IDeviceProfileUploadPayload, ack?: AckResponse) => {
        try {
          const result = await DeviceService.uploadDeviceProfile(
            child.childId,
            payload || {},
            child.parentId,
          );
          ack?.({ success: true, data: result });
        } catch (error) {
          ack?.({
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      },
    );

    // Live internet / network connectivity change reported by child device
    socket.on(
      "device:connectivity",
      async (payload: IDeviceOnlineStatusUploadPayload, ack?: AckResponse) => {
        try {
          const result = await DeviceService.updateDeviceOnlineStatus(
            child.childId,
            child.parentId,
            {
              isOnline: Boolean(payload?.isOnline),
              networkType: payload?.networkType,
              wifiSsid: payload?.wifiSsid,
            },
          );
          ack?.({ success: true, data: result });
        } catch (error) {
          ack?.({
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      },
    );

    // Live battery status update reported by child device
    socket.on(
      "device:battery",
      async (payload: IDeviceBatteryUploadPayload, ack?: AckResponse) => {
        try {
          const result = await DeviceService.updateDeviceBattery(
            child.childId,
            child.parentId,
            payload,
          );
          ack?.({ success: true, data: result });
        } catch (error) {
          ack?.({
            success: false,
            error: error instanceof Error ? error.message : "Failed to update battery status",
          });
        }
      },
    );

    // Live acknowledgment from child device that remote lock/unlock command was applied locally
    socket.on(
      "device:lock_synced",
      async (payload: { isLocked: boolean; timestamp?: string }, ack?: AckResponse) => {
        try {
          emitToUser(child.parentId, SOCKET_EVENTS.DEVICE_LOCK_ACKNOWLEDGED, {
            childId: child.childId,
            childName: child.name,
            isLocked: Boolean(payload?.isLocked),
            timestamp: payload?.timestamp || new Date().toISOString(),
          });
          ack?.({ success: true });
        } catch (error) {
          ack?.({
            success: false,
            error: error instanceof Error ? error.message : "Unknown error",
          });
        }
      },
    );

    // Live playback acknowledgment from child device for Emergency Voice Notes
    socket.on(
      SOCKET_EVENTS.EMERGENCY_VN_ACKNOWLEDGED,
      async (
        payload: { voiceNoteId: string; status: any; failureReason?: string },
        ack?: AckResponse,
      ) => {
        try {
          if (!payload?.voiceNoteId || !payload?.status) {
            return ack?.({ success: false, error: "voiceNoteId and status are required." });
          }
          const result = await EmergencyService.updateVoiceNoteStatus(
            payload.voiceNoteId,
            payload.status,
            payload.failureReason,
          );
          ack?.({ success: true, data: result });
        } catch (error) {
          ack?.({
            success: false,
            error: error instanceof Error ? error.message : "Failed to acknowledge voice note",
          });
        }
      },
    );
  }
};

export const DeviceSocket = {
  emitDevicePermissionsUpdated,
  emitDeviceProfileUpdated,
  registerDeviceSocketHandlers,
};

export default DeviceSocket;
