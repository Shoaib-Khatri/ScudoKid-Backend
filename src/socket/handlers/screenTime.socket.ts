import { Socket, Server as SocketServer } from "socket.io";
import { SocketChild } from "../handshake";
import { ScreenTimeService } from "../../modules/screenTime/screenTime.service";
import {
  ICreateTimeRequestPayload,
  ISyncScreenTimeTelemetryPayload,
} from "../../interfaces/screenTime.interface";

type AckResponse = (res: { success: boolean; data?: unknown; error?: string }) => void;

/**
 * Listens for live screen time events emitted by the child device.
 * Only wired up for authenticated child-device sockets.
 */
export const registerScreenTimeSocketHandlers = (_io: SocketServer, socket: Socket): void => {
  const child = socket.data.child as SocketChild | undefined;
  if (!child) return;

  /**
   * Child device syncs screen time and unlock count in real time.
   */
  socket.on(
    "screen_time:telemetry_sync",
    async (payload: ISyncScreenTimeTelemetryPayload, ack?: AckResponse) => {
      try {
        const result = await ScreenTimeService.syncTelemetry(child.childId, payload);
        ack?.({ success: true, data: result });
      } catch (error) {
        ack?.({
          success: false,
          error: error instanceof Error ? error.message : "Failed to sync telemetry",
        });
      }
    },
  );

  /**
   * Child device requests more screen time in real time.
   */
  socket.on(
    "screen_time:request_time",
    async (payload: ICreateTimeRequestPayload, ack?: AckResponse) => {
      try {
        const result = await ScreenTimeService.submitTimeRequest(child.childId, payload);
        ack?.({ success: true, data: result });
      } catch (error) {
        ack?.({
          success: false,
          error: error instanceof Error ? error.message : "Failed to submit time request",
        });
      }
    },
  );
};

export default registerScreenTimeSocketHandlers;

