# Socket.IO Architecture

A reusable pattern for adding real-time (WebSocket) features to an Express + TypeScript + TypeORM backend, extracted from this project's implementation. Copy the folder structure and files below into a new project and adapt the imports.

## Dependencies

```json
{
  "socket.io": "^4.8.3",
  "jsonwebtoken": "^9.0.3"
}
```

Uses whatever JWT/auth utilities your HTTP API already has — sockets authenticate with the **same access tokens** issued by your REST login endpoints, so there's no separate socket-auth system to build.

## Folder structure

```
src/
  constant/
    socket.ts              # Event name + room name constants (single source of truth)
  socket/
    index.ts                # initSocket(), connection handler, emit helpers, getIo()
    handshake.ts             # JWT auth middleware run before every connection
    handlers/
      <feature>.ts           # One file per real-time feature (e.g. chat.ts, tracking.ts)
      <feature2>.ts
  bootstrap.ts               # Calls initSocket(httpServer) during app startup
  index.ts                   # Creates the raw http.Server that both Express and Socket.IO share
```

Design principles this follows:

- **One `http.Server` for both Express and Socket.IO.** You don't run a separate WS server on a different port — Socket.IO attaches to the same server your Express `app` listens on.
- **Reuse your existing auth, don't reinvent it.** The socket handshake middleware calls the exact same "resolve user from a JWT" function your HTTP `authMiddleware` uses. One source of truth for "is this user still valid" (active, not locked, session not revoked).
- **Room-per-entity, not broadcast-by-default.** Every emit targets a room (`user:<id>`, `<feature>:<entityId>`, etc.) so clients only receive events relevant to them. A handful of helpers (`emitToUser`, `emitToRoom`, `emitToAll`) cover every case.
- **One handler file per feature domain.** Each file exports a single `register<Feature>Handlers(io, socket)` function. `socket/index.ts` calls all of them on every connection. This keeps `socket/index.ts` itself tiny and stable as features are added.
- **Events and room-name builders live in one constants file**, imported by both the socket layer and any REST route handler that needs to emit an event after a normal HTTP request completes (e.g. "owner approved a request → notify the assigned worker's socket").

---

## 1. `src/constant/socket.ts` — event & room naming

```ts
export const SOCKET_EVENTS = {
  // Group events by feature/domain with a comment header, colon-namespaced
  // "domain:action" names (avoids collisions, self-documents client code).

  // Example: order lifecycle
  ORDER_CREATED: "order:created",
  ORDER_UPDATED: "order:updated",
  ORDER_CANCELLED: "order:cancelled",

  // Example: a per-entity chat/join pattern
  CHAT_JOIN: "chat:join",
  CHAT_MESSAGE: "chat:message",

  // Example: live location / presence-style stream
  LOCATION_UPDATE: "location:update",
} as const;

// Alias kept for call sites that prefer the shorter name.
export const SocketEvents = SOCKET_EVENTS;

export const SOCKET_ROOMS = {
  // Every authenticated socket auto-joins its own user room — lets any
  // server-side code target "this one user" without knowing their socket id.
  user: (userId: string) => `user:${userId}`,

  // One room-builder function per entity type a client can subscribe to.
  // Clients join these explicitly via a `<feature>:join` socket event.
  order: (orderId: string) => `order:${orderId}`,
  chat: (chatId: string) => `chat:${chatId}`,

  // Optional: a room per tenant/company for broadcast-to-everyone-in-org events.
  company: (companyId: string) => `company:${companyId}`,
};
```

**Why this file exists on its own:** REST route handlers need `SOCKET_ROOMS.order(id)` to emit into a room *after* a normal HTTP request finishes — they should never import anything from inside `socket/`, only from this constants file. Keeps the dependency direction one-way: `socket/` → business logic is fine, business logic → `socket/index.ts` internals is not.

---

## 2. `src/socket/handshake.ts` — auth middleware

Runs once per connection attempt, before `connection` fires. Rejects the socket outright if the token is missing/invalid — the client never gets a "connected" event, it gets a `connect_error`.

```ts
import { Socket } from "socket.io";
import { resolveAuthenticatedUser } from "../middlewares/auth"; // same fn your HTTP authMiddleware uses
import * as jwtService from "../services/jwt";

export interface SocketUser {
  id: string;
  role: string;
  iat?: number;
}

export const socketHandshake = async (
  socket: Socket,
  next: (err?: Error) => void,
): Promise<void> => {
  // Accept the token from any of the three places different client
  // libraries/platforms tend to put it.
  const token =
    socket.handshake.auth?.token ||
    (socket.handshake.query?.token as string | undefined) ||
    socket.handshake.headers?.authorization?.split(" ")[1];

  if (!token) return next(new Error("No authentication token"));

  let decoded: ReturnType<typeof jwtService.verifyAccessToken>;
  try {
    decoded = jwtService.verifyAccessToken(token);
  } catch {
    return next(new Error("Invalid or expired token"));
  }

  if (!decoded.id) return next(new Error("Invalid or expired token"));

  try {
    // Re-resolve from the DB rather than trusting the JWT payload alone —
    // catches deactivated accounts / revoked sessions immediately, not just
    // at next HTTP call.
    const user = await resolveAuthenticatedUser(decoded.id, decoded.iat);
    socket.data.user = {
      id: user.id,
      role: user.role?.name ?? "",
      iat: decoded.iat,
    };
    next();
  } catch {
    next(new Error("Account is deactivated, suspended, or session was revoked"));
  }
};
```

`resolveAuthenticatedUser` here is whatever function your HTTP auth middleware already calls to turn a decoded JWT into a live user record (checks `isActive`, checks `sessionsInvalidatedAt` against the token's `iat`, etc.). Reusing it means a user who gets deactivated or logs out everywhere is cut off from sockets the same way they're cut off from the REST API — no separate logic to keep in sync.

---

## 3. `src/socket/index.ts` — server init, connection handling, emit helpers

```ts
import { Server as HttpServer } from "node:http";
import { Socket, Server as SocketServer } from "socket.io";
import { SOCKET_ROOMS } from "../constant/socket";
import { resolveAuthenticatedUser } from "../middlewares/auth";
import { registerChatHandlers } from "./handlers/chat";
import { registerLocationHandlers } from "./handlers/location";
import { SocketUser, socketHandshake } from "./handshake";

let io: SocketServer;

// Periodically re-checks every still-connected socket's user against the DB
// (deactivated / session-revoked since they connected) and force-disconnects
// them if the check fails. The handshake only runs once, at connect time —
// this is what catches "account got deactivated 20 minutes into a long-lived
// connection" without waiting for the client to reconnect.
const REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

const startPeriodicRevalidation = (server: SocketServer): NodeJS.Timeout =>
  setInterval(() => {
    for (const socket of server.sockets.sockets.values()) {
      const user = socket.data.user as SocketUser | undefined;
      if (!user) continue;
      resolveAuthenticatedUser(user.id, user.iat).catch(() => socket.disconnect(true));
    }
  }, REVALIDATE_INTERVAL_MS);

export const initSocket = (httpServer: HttpServer): SocketServer => {
  const allowedOrigins = [process.env.FRONTEND_URL, process.env.ADMIN_FRONTEND_URL].filter(
    Boolean,
  ) as string[];

  if (allowedOrigins.length === 0) {
    console.warn(
      "[Socket] FRONTEND_URL is not set — falling back to a non-credentialed wildcard CORS origin.",
    );
  }

  io = new SocketServer(httpServer, {
    cors: {
      origin: allowedOrigins.length > 0 ? allowedOrigins : "*",
      methods: ["GET", "POST"],
      credentials: allowedOrigins.length > 0,
    },
    transports: ["websocket", "polling"],
  });

  io.use(socketHandshake);

  io.on("connection", (socket: Socket) => {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) return; // handshake already rejected unauthenticated sockets; defensive only

    // Every socket auto-joins its own user room — server code can now target
    // "notify user X" without tracking which socket id(s) belong to them.
    socket.join(SOCKET_ROOMS.user(user.id));

    // Register each feature's event listeners on this socket.
    registerChatHandlers(io, socket);
    registerLocationHandlers(io, socket);

    socket.on("disconnect", () => {
      // Socket.IO automatically cleans up room membership on disconnect —
      // nothing to do here unless you need custom presence/cleanup logic.
    });
  });

  startPeriodicRevalidation(io);

  return io;
};

// ─── Emit Helpers ─────────────────────────────────────────────────────────
// Import these from REST controllers/services to push a real-time event
// after a normal HTTP request completes. `io` is module-private — nothing
// outside this file should reach into the raw Socket.IO server directly.

export const emitToUser = (userId: string, event: string, data: unknown): void => {
  io?.to(SOCKET_ROOMS.user(userId)).emit(event, data);
};

export const emitToCompany = (companyId: string, event: string, data: unknown): void => {
  io?.to(SOCKET_ROOMS.company(companyId)).emit(event, data);
};

export const emitToRoom = (room: string, event: string, data: unknown): void => {
  io?.to(room).emit(event, data);
};

export const emitToAll = (event: string, data: unknown): void => {
  io?.emit(event, data);
};

export const getIo = (): SocketServer => io;
```

`io?.` (optional chaining) everywhere matters: it makes every emit helper a safe no-op if called before `initSocket()` has run (e.g. during tests, or a code path that fires before bootstrap finishes) instead of throwing.

---

## 4. `src/socket/handlers/<feature>.ts` — one file per feature

Each handler file owns exactly one real-time feature's `socket.on(...)` listeners. Two real shapes, taken from this project:

### 4a. Simple join/leave + presence-style broadcast (`handlers/location.ts`)

```ts
import { Socket, Server as SocketServer } from "socket.io";
import { SOCKET_EVENTS, SOCKET_ROOMS } from "../../constant/socket";
import { SocketUser } from "../handshake";

export const registerLocationHandlers = (io: SocketServer, socket: Socket): void => {
  const user = socket.data.user as SocketUser | undefined;
  if (!user) return;

  // Client explicitly subscribes to one entity's room (e.g. viewing an
  // order's tracking screen) — nothing is pushed to them before this.
  socket.on(
    SOCKET_EVENTS.ORDER_JOIN,
    (orderId: string, ack?: (res: { success: boolean }) => void) => {
      if (orderId) {
        socket.join(SOCKET_ROOMS.order(orderId));
        ack?.({ success: true });
      }
    },
  );

  socket.on(
    SOCKET_EVENTS.ORDER_LEAVE,
    (orderId: string, ack?: (res: { success: boolean }) => void) => {
      if (orderId) {
        socket.leave(SOCKET_ROOMS.order(orderId));
        ack?.({ success: true });
      }
    },
  );

  // A client streams its own state (e.g. GPS ping every few seconds) and the
  // server fans it out to everyone watching that entity, plus a global feed
  // for admin dashboards.
  socket.on(
    SOCKET_EVENTS.LOCATION_UPDATE,
    (
      payload: { orderId: string; latitude: number; longitude: number },
      ack?: (res: { success: boolean }) => void,
    ) => {
      if (payload?.orderId) {
        const update = { userId: user.id, ...payload, timestamp: new Date().toISOString() };
        io.to(SOCKET_ROOMS.order(payload.orderId)).emit(SOCKET_EVENTS.LOCATION_UPDATE, update);
        ack?.({ success: true });
      }
    },
  );
};
```

### 4b. Authorization check + DB write + multi-room fan-out (`handlers/chat.ts`)

This is the shape to copy for "two people chatting about one entity, each gets notified via their own user room too" (not just whoever's in the shared room at that moment — covers the case where the other party isn't currently viewing the chat screen).

```ts
import { Socket, Server as SocketServer } from "socket.io";
import { SOCKET_EVENTS, SOCKET_ROOMS } from "../../constant/socket";
import { repositories } from "../../entities"; // your TypeORM repository registry
import { SocketUser } from "../handshake";

// Authorization lives in the handler, not just "did they join the room" —
// joining a room is a client-side convenience, never treat room membership
// itself as proof of access.
const resolveChatParticipant = async (chatId: string, user: SocketUser) => {
  const chat = await repositories.chat.findOne({ where: { id: chatId } });
  if (!chat) return null;
  if (chat.userAId === user.id || chat.userBId === user.id) return chat;
  return null;
};

export const registerChatHandlers = (io: SocketServer, socket: Socket): void => {
  const user = socket.data.user as SocketUser | undefined;
  if (!user) return;

  socket.on(
    SOCKET_EVENTS.CHAT_JOIN,
    async (chatId: string, ack?: (res: { error?: string }) => void) => {
      const chat = await resolveChatParticipant(chatId, user);
      if (!chat) {
        ack?.({ error: "Chat not found or you are not a participant." });
        return;
      }
      socket.join(SOCKET_ROOMS.chat(chatId));
      ack?.({});
    },
  );

  socket.on(
    SOCKET_EVENTS.CHAT_MESSAGE,
    async (
      payload: { chatId?: string; body?: string },
      ack?: (res: { error?: string }) => void,
    ) => {
      const { chatId, body } = payload ?? {};
      if (!chatId || !body?.trim()) {
        ack?.({ error: "chatId and body are required." });
        return;
      }

      const chat = await resolveChatParticipant(chatId, user);
      if (!chat) {
        ack?.({ error: "Chat not found or you are not a participant." });
        return;
      }

      const saved = await repositories.chatMessage.save(
        repositories.chatMessage.create({ chatId, senderId: user.id, body: body.trim() }),
      );

      // Fan out three ways: to whoever's actively viewing the chat room,
      // AND to each participant's personal room (covers "other party has
      // the app open but isn't on this chat screen right now" — e.g. to
      // update an unread-count badge elsewhere in the UI).
      io.to(SOCKET_ROOMS.chat(chatId)).emit(SOCKET_EVENTS.CHAT_MESSAGE, saved);
      io.to(SOCKET_ROOMS.user(chat.userAId)).emit(SOCKET_EVENTS.CHAT_MESSAGE, saved);
      io.to(SOCKET_ROOMS.user(chat.userBId)).emit(SOCKET_EVENTS.CHAT_MESSAGE, saved);

      ack?.({});
    },
  );
};
```

**Pattern to always follow:** every `socket.on(event, handler)` takes an optional `ack` callback as its last argument and calls it with `{}`/`{success: true}` on success or `{error: "..."}` on failure. This gives the client a request/response-style API on top of Socket.IO's fire-and-forget default (`socket.emit(event, payload, (response) => { ... })` on the client side), so the UI can show "message failed to send" instead of guessing.

---

## 5. Wiring into the HTTP server

`src/index.ts` (or your main entrypoint) — create ONE `http.Server`, hand it to both Express and `bootstrap`:

```ts
import { createServer } from "node:http";
import express from "express";
import { bootstrap } from "./bootstrap";

const app = express();
// ... all your Express middleware/routes ...

const httpServer = createServer(app); // shared by Express and Socket.IO
const PORT = Number(process.env.PORT) || 5000;

bootstrap(httpServer)
  .then(() => {
    httpServer.listen(PORT, () => console.log(`Listening on :${PORT}`));
  })
  .catch((err) => {
    console.error("Bootstrap failed:", err);
    process.exit(1);
  });
```

`src/bootstrap.ts` — call `initSocket` alongside your other startup steps (DB connect, config load, cron jobs):

```ts
import type { Server } from "node:http";
import { AppDataSource } from "./config/database";
import { initSocket } from "./socket";

export async function bootstrap(httpServer: Server): Promise<void> {
  await AppDataSource.initialize();
  console.log("[DB] Connected.");

  initSocket(httpServer);
  console.log("[Socket] Initialised.");

  // ... any other startup steps (schedulers, etc.) ...
}
```

---

## 6. Emitting from REST route handlers

The whole point of the emit helpers: a normal HTTP request (e.g. "Owner approves a request") can push a live update to whoever's affected, without that code knowing anything about sockets internals.

```ts
// Inside a normal service.ts function, after committing the DB change:
import { emitToAll, emitToRoom } from "../../socket";
import { SOCKET_EVENTS, SOCKET_ROOMS, SocketEvents } from "../../constant/socket";

export const approveOrder = async (payload: { orderId: string; actor: AuthUser }) => {
  // ... validate, update DB, save ...

  const socketPayload = { orderId: payload.orderId, status: "approved", approvedAt: new Date() };

  // Global feed (e.g. an admin dashboard showing all activity)
  emitToAll(SocketEvents.ORDER_UPDATED, socketPayload);

  // Anyone currently viewing this specific order
  emitToRoom(SOCKET_ROOMS.order(payload.orderId), SOCKET_EVENTS.ORDER_UPDATED, socketPayload);

  return { ...socketPayload };
};
```

Import `emitToUser`/`emitToCompany`/`emitToRoom`/`emitToAll` from `../../socket` (never reach into `getIo()` from business logic unless you genuinely need raw Socket.IO server access — e.g. to check `io.sockets.adapter.rooms` for presence).

---

## 7. Client connection pattern

```ts
// Web/React Native/Flutter (via socket_io_client) — same shape everywhere:
import { io } from "socket.io-client";

const socket = io("https://api.example.com", {
  auth: { token: accessToken }, // preferred — read in handshake.ts's socket.handshake.auth.token
  transports: ["websocket"],
});

socket.on("connect", () => console.log("connected"));
socket.on("connect_error", (err) => console.error("socket auth failed:", err.message));

// Subscribe to one entity's room
socket.emit("order:join", orderId, (res: { success?: boolean; error?: string }) => {
  if (res.error) console.error(res.error);
});

// Listen for events
socket.on("order:updated", (payload) => { /* update UI */ });

// Send with an ack (request/response over the socket)
socket.emit("chat:message", { chatId, body: "hi" }, (res: { error?: string }) => {
  if (res.error) showToast(res.error);
});
```

If a platform can't set `auth.token` (rare), the handshake also accepts `?token=` as a query param or an `Authorization: Bearer <token>` header — see `handshake.ts`.

---

## 8. Adding a new real-time feature — checklist

1. **Add events** to `SOCKET_EVENTS` in `constant/socket.ts` (`"domain:action"` naming), and a room-builder in `SOCKET_ROOMS` if the feature is scoped to an entity (not just per-user).
2. **Create `socket/handlers/<feature>.ts`** exporting `register<Feature>Handlers(io, socket)`. Put authorization checks (does this user actually have access to this entity?) inside the handler itself — never trust that "they joined the room" means "they're allowed to."
3. **Register it** in `socket/index.ts`'s `connection` handler: `register<Feature>Handlers(io, socket);`.
4. **Emit from REST code** where relevant, using `emitToUser`/`emitToRoom`/`emitToCompany`/`emitToAll` imported from `socket/index.ts` — never emit raw strings, always the `SOCKET_EVENTS` constants.
5. **Document the event contract** (payload shape) next to the constant, or in this file, so frontend/mobile devs aren't reverse-engineering it from handler code.

## 9. Gotchas / conventions worth keeping

- **Auth is re-checked periodically, not just at connect time.** A long-lived socket for a user who gets deactivated mid-session should be force-disconnected within `REVALIDATE_INTERVAL_MS`, not stay open until they reconnect. Don't skip `startPeriodicRevalidation` when porting this.
- **Room membership ≠ authorization.** `socket.join(room)` is just "deliver events sent to this room to this socket" — it does not gate who's *allowed* to join. Always re-check access inside the handler before joining and before processing any write.
- **CORS for sockets is separate from Express CORS** — Socket.IO's `cors` option in the `new SocketServer(httpServer, { cors: {...} })` config, not your Express `cors()` middleware. Easy to forget and get silently-failing connections in production with no obvious error.
- **Never emit an entity's full DB row if it contains sensitive fields** (password hashes, tokens) — build an explicit payload object like the examples above, don't `io.emit(event, entity)` a raw TypeORM entity.
- **`emitToAll` is for admin/global dashboards, not general notifications.** Default to `emitToUser`/`emitToRoom`; broadcasting to every connected socket for a per-user event is a scaling and privacy foot-gun.
