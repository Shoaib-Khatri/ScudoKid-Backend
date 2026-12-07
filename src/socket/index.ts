import { Server as HttpServer } from "node:http";
import { Socket, Server as SocketServer } from "socket.io";
import { SOCKET_ROOMS, SOCKET_EVENTS } from "../constant/socket";
import { resolveAuthenticatedUser } from "../helpers/auth";
import { Child } from "../models/Child";
import { DeviceProfile } from "../models/DeviceProfile";
import { logger } from "../config/logger";
import { registerDeviceSocketHandlers } from "./handlers/device.socket";
import { registerAppSocketHandlers } from "./handlers/app.socket";
import { registerWebsiteSocketHandlers } from "./handlers/website.socket";
import { registerScreenTimeSocketHandlers } from "./handlers/screenTime.socket";
import { SocketUser, SocketChild, socketHandshake } from "./handshake";

let io: SocketServer;

/**
 * Periodically re-checks every still-connected socket's user/child against
 * the DB (deactivated account / unlinked device / session-revoked since they
 * connected) and force-disconnects them if the check fails. Handshake only
 * runs once at connect time.
 */
const REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

const startPeriodicRevalidation = (server: SocketServer): NodeJS.Timeout => {
  const timer = setInterval(() => {
    for (const socket of server.sockets.sockets.values()) {
      const user = socket.data.user as SocketUser | undefined;
      const child = socket.data.child as SocketChild | undefined;

      if (user) {
        resolveAuthenticatedUser(user.id).catch(() => socket.disconnect(true));
      } else if (child) {
        Child.findByPk(child.childId)
          .then((record) => {
            if (!record || !record.isLinked) socket.disconnect(true);
          })
          .catch(() => socket.disconnect(true));
      }
    }
  }, REVALIDATE_INTERVAL_MS);
  if (typeof timer.unref === "function") {
    timer.unref();
  }
  return timer;
};

/**
 * Initialize Socket.IO with HTTP server, CORS, handshake middleware,
 * and connection listeners.
 */
export const initSocket = (httpServer: HttpServer): SocketServer => {
  // Parse allowed origins from FRONTEND_URL, ADMIN_FRONTEND_URL, or ALLOWED_ORIGINS
  const normalizeOrigin = (origin: string): string => origin.trim().replace(/\/+$/, "");
  const configuredOrigins = [
    process.env.FRONTEND_URL,
    process.env.ADMIN_FRONTEND_URL,
    ...(process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim())
      : []),
  ]
    .filter((o): o is string => Boolean(o))
    .map(normalizeOrigin);

  const hasWildcard = configuredOrigins.includes("*") || configuredOrigins.length === 0;
  const allowedSocketOrigins = Array.from(
    new Set([...configuredOrigins, "https://scudokid-backend.fly.dev"]),
  );

  if (hasWildcard) {
    logger.warn("[Socket] Specific FRONTEND_URL not set — allowing all origins for sockets.");
  }

  io = new SocketServer(httpServer, {
    cors: {
      origin: hasWildcard ? "*" : allowedSocketOrigins,
      methods: ["GET", "POST"],
      credentials: !hasWildcard,
    },
    transports: ["websocket", "polling"],
  });

  // 1. Handshake authentication
  io.use(socketHandshake);

  // 2. Connection handler
  io.on("connection", (socket: Socket) => {
    const user = socket.data.user as SocketUser | undefined;
    const child = socket.data.child as SocketChild | undefined;

    if (user) {
      // Every authenticated parent/user socket auto-joins its own user room —
      // server code can target "notify user X" without tracking socket IDs
      socket.join(SOCKET_ROOMS.user(user.id));
    } else if (child) {
      // Child devices join their own device room for future direct-to-device pushes
      socket.join(SOCKET_ROOMS.device(child.childId));

      // Mark child device as online in DB & notify parent room immediately
      const now = new Date();
      Child.update({ isOnline: true, lastSeenAt: now }, { where: { id: child.childId } }).catch(() => {});
      DeviceProfile.upsert({ childId: child.childId, isOnline: true, lastSeenAt: now, lastCapturedAt: now }).catch(() => {});
      emitToUser(child.parentId, SOCKET_EVENTS.CHILD_ONLINE_STATUS_CHANGED, {
        childId: child.childId,
        childName: child.name,
        isOnline: true,
        lastSeenAt: now.toISOString(),
      });
    } else {
      return;
    }

    // Register feature event listeners
    registerDeviceSocketHandlers(io, socket);
    registerAppSocketHandlers(io, socket);
    registerWebsiteSocketHandlers(io, socket);
    registerScreenTimeSocketHandlers(io, socket);

    socket.on("disconnect", () => {
      if (child) {
        // Delay check to allow reconnects/network handoffs without flickering offline
        setTimeout(() => {
          const deviceRoom = io?.sockets.adapter.rooms.get(SOCKET_ROOMS.device(child.childId));
          const hasRemainingSockets = Boolean(deviceRoom && deviceRoom.size > 0);
          if (!hasRemainingSockets) {
            const now = new Date();
            Child.update({ isOnline: false, lastSeenAt: now }, { where: { id: child.childId } }).catch(() => {});
            DeviceProfile.update({ isOnline: false, lastSeenAt: now }, { where: { childId: child.childId } }).catch(() => {});
            emitToUser(child.parentId, SOCKET_EVENTS.CHILD_ONLINE_STATUS_CHANGED, {
              childId: child.childId,
              childName: child.name,
              isOnline: false,
              lastSeenAt: now.toISOString(),
            });
          }
        }, 1000);
      }
    });
  });

  // 3. Periodic revalidation
  startPeriodicRevalidation(io);

  return io;
};

// ─── Emit Helpers ─────────────────────────────────────────────────────────
// Safe no-ops via optional chaining if called before initSocket() runs.

export const emitToUser = (userId: string, event: string, data: unknown): void => {
  io?.to(SOCKET_ROOMS.user(userId)).emit(event, data);
};

export const emitToDevice = (childId: string, event: string, data: unknown): void => {
  io?.to(SOCKET_ROOMS.device(childId)).emit(event, data);
};

export const emitToRoom = (room: string, event: string, data: unknown): void => {
  io?.to(room).emit(event, data);
};

export const emitToAll = (event: string, data: unknown): void => {
  io?.emit(event, data);
};

export const getIo = (): SocketServer => io;
