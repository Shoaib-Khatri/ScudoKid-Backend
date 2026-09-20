import { Server as HttpServer } from 'node:http';
import { Socket, Server as SocketServer } from 'socket.io';
import { SOCKET_ROOMS } from '../constant/socket';
import { resolveAuthenticatedUser } from '../middleware/auth.middleware';
import { registerExampleHandlers } from './handlers/example';
import { SocketUser, socketHandshake } from './handshake';

let io: SocketServer;

/**
 * Periodically re-checks every still-connected socket's user against the DB
 * (deactivated / session-revoked since they connected) and force-disconnects
 * them if the check fails. Handshake only runs once at connect time.
 */
const REVALIDATE_INTERVAL_MS = 5 * 60 * 1000;

const startPeriodicRevalidation = (server: SocketServer): NodeJS.Timeout => {
    const timer = setInterval(() => {
        for (const socket of server.sockets.sockets.values()) {
            const user = socket.data.user as SocketUser | undefined;
            if (!user) continue;
            resolveAuthenticatedUser(user.id, user.iat).catch(() => socket.disconnect(true));
        }
    }, REVALIDATE_INTERVAL_MS);
    if (typeof timer.unref === 'function') {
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
    const configuredOrigins = [
        process.env.FRONTEND_URL,
        process.env.ADMIN_FRONTEND_URL,
        ...(process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()) : []),
    ].filter(Boolean) as string[];

    const hasWildcard = configuredOrigins.includes('*') || configuredOrigins.length === 0;

    if (hasWildcard) {
        console.warn(
            '[Socket] Specific FRONTEND_URL not set — allowing all origins for sockets.'
        );
    }

    io = new SocketServer(httpServer, {
        cors: {
            origin: hasWildcard ? '*' : configuredOrigins,
            methods: ['GET', 'POST'],
            credentials: !hasWildcard,
        },
        transports: ['websocket', 'polling'],
    });

    // 1. Handshake authentication
    io.use(socketHandshake);

    // 2. Connection handler
    io.on('connection', (socket: Socket) => {
        const user = socket.data.user as SocketUser | undefined;
        if (!user) return;

        // Every socket auto-joins its own user room — server code can target
        // "notify user X" without tracking socket IDs
        socket.join(SOCKET_ROOMS.user(user.id));

        // Register feature event listeners
        registerExampleHandlers(io, socket);

        socket.on('disconnect', () => {
            // Room cleanup is handled automatically by Socket.IO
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

export const emitToRoom = (room: string, event: string, data: unknown): void => {
    io?.to(room).emit(event, data);
};

export const emitToAll = (event: string, data: unknown): void => {
    io?.emit(event, data);
};

export const getIo = (): SocketServer => io;

export default {
    initSocket,
    emitToUser,
    emitToRoom,
    emitToAll,
    getIo,
};
