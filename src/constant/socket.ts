/**
 * Socket.IO Event and Room naming constants.
 * Single source of truth for both socket handlers and REST controllers/services.
 */

export const SOCKET_EVENTS = {
    // Example event as reference
    EXAMPLE: 'example',
} as const;

// Alias kept for call sites that prefer the shorter or PascalCase name.
export const SocketEvents = SOCKET_EVENTS;

export const SOCKET_ROOMS = {
    // Every authenticated socket auto-joins its own user room — lets any
    // server-side code target "this one user" without knowing their socket id.
    user: (userId: string) => `user:${userId}`,

    // Room-builder function for example entity subscriptions
    example: (id: string) => `example:${id}`,
};

export default {
    SOCKET_EVENTS,
    SocketEvents,
    SOCKET_ROOMS,
};
