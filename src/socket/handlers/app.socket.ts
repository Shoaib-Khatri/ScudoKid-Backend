import { Socket, Server as SocketServer } from "socket.io";
import { SocketChild } from "../handshake";
import { AppService } from "../../modules/app/app.service";
import { IInstalledAppPayload } from "../../interfaces/app.interface";

type AckResponse = (res: { success: boolean; data?: unknown; error?: string }) => void;

/**
 * Listens for live install/uninstall events the child app emits the instant
 * its OS package-added / package-removed broadcast receiver fires. Only
 * wired up for authenticated child-device sockets — parents don't emit
 * these, they only receive the resulting `device:app_installed` /
 * `device:app_uninstalled` notifications.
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

  socket.on(
    "app:uninstalled",
    async (payload: { packageName: string }, ack?: AckResponse) => {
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
    },
  );
};

export default registerAppSocketHandlers;
