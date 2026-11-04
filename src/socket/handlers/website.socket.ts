import { Socket, Server as SocketServer } from "socket.io";
import { SocketChild } from "../handshake";
import { WebsiteService } from "../../modules/website/website.service";
import { IRecordWebsiteAttemptPayload } from "../../interfaces/website.interface";

type AckResponse = (res: { success: boolean; data?: unknown; error?: string }) => void;

/**
 * Listens for live website access attempts that the child device emits.
 * Only wired up for authenticated child-device sockets.
 */
export const registerWebsiteSocketHandlers = (_io: SocketServer, socket: Socket): void => {
  const child = socket.data.child as SocketChild | undefined;
  if (!child) return;

  /**
   * Child device reports an intercepted/blocked website attempt in real time.
   */
  socket.on(
    "website:access_attempt",
    async (payload: IRecordWebsiteAttemptPayload, ack?: AckResponse) => {
      try {
        const result = await WebsiteService.recordWebsiteAccessAttempt(
          child.childId,
          child.parentId,
          child.name,
          payload,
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
};

export default registerWebsiteSocketHandlers;
