/**
 * Socket.IO Event and Room naming constants.
 * Single source of truth for both socket handlers and REST controllers/services.
 */

export const SOCKET_EVENTS = {
  // Example event as reference
  EXAMPLE: "example",

  // Child device pairing lifecycle
  PAIRING_STARTED: "child:pairing_started",
  PAIRING_SUCCESS: "child:pairing_success",
  DEVICE_UNPAIRED: "child:device_unpaired",
} as const;

export const SOCKET_ROOMS = {
  // Every authenticated socket auto-joins its own user room — lets any
  // server-side code target "this one user" without knowing their socket id.
  user: (userId: string) => `user:${userId}`,

  // Room-builder function for example entity subscriptions
  example: (id: string) => `example:${id}`,
};
