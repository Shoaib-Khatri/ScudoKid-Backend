import { Socket, Server as SocketServer } from "socket.io";
import { SocketChild } from "../handshake";
import { emitToUser } from "../index";
import { AppService } from "../../modules/app/app.service";
import { IInstalledAppPayload } from "../../interfaces/app.interface";

type AckResponse = (res: { success: boolean; data?: unknown; error?: string }) => void;

/**
 * Listens for live install/uninstall events and block policy acknowledgements
 * that the child app emits. Only wired up for authenticated child-device sockets.
 *
 * childId/parentId come from the authenticated socket (set during the
 * handshake), never from the client payload — a child device can only ever
 * report changes for itself.
 */
export const registerAppSocketHandlers = (_io: SocketServer, socket: Socket): void => {
  const child = socket.data.child as SocketChild | undefined;
  if (!child) return;

  socket.on("app:installed", async (payload: IInstalledAppPayload, ack?: AckResponse) => {
    try {
      const app = await AppService.recordAppInstalled(
        child.childId,
        child.parentId,
        child.name,
        payload,
      );
      ack?.({ success: true, data: app.toJSON() });
    } catch (error) {
      ack?.({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  socket.on("app:uninstalled", async (payload: { packageName: string }, ack?: AckResponse) => {
    try {
      await AppService.recordAppUninstalled(
        child.childId,
        child.parentId,
        child.name,
        payload?.packageName,
      );
      ack?.({ success: true });
    } catch (error) {
      ack?.({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
    }
  });

  socket.on(
    "app:block_synced",
    async (payload: { packageName: string; isBlocked: boolean }, ack?: AckResponse) => {
      try {
        if (!payload?.packageName) {
          return ack?.({ success: false, error: "packageName is required" });
        }
        emitToUser(child.parentId, "device:app_block_acknowledged", {
          childId: child.childId,
          childName: child.name,
          packageName: payload.packageName,
          isBlocked: Boolean(payload.isBlocked),
          timestamp: new Date().toISOString(),
        });
        ack?.({ success: true });
      } catch (error) {
        ack?.({ success: false, error: error instanceof Error ? error.message : "Unknown error" });
      }
    },
  );
};

export default registerAppSocketHandlers;
