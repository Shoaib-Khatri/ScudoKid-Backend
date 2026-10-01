import { Socket, Server as SocketServer } from "socket.io";
import { emitToUser } from "../index";
import { SOCKET_EVENTS, SOCKET_ROOMS } from "../../constant/socket";
import { SocketUser } from "../handshake";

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
  if (!user) return;

  // Real-time ping/heartbeat from child device or parent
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

  // Join child device room for device-specific live monitoring
  socket.on(
    "device:join",
    (payload: { childId: string }, ack?: (res: { success: boolean; room: string }) => void) => {
      if (payload?.childId) {
        const room = SOCKET_ROOMS.device(payload.childId);
        socket.join(room);
        ack?.({ success: true, room });
      }
    },
  );
};

export const DeviceSocket = {
  emitDevicePermissionsUpdated,
  emitDeviceProfileUpdated,
  registerDeviceSocketHandlers,
};

export default DeviceSocket;
