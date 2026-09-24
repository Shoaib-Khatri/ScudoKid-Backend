import { Socket } from "socket.io";
import Boom from "@hapi/boom";
import { authenticateToken } from "../helpers/auth";

export interface SocketUser {
  id: string;
  role: string;
  iat?: number;
}

/**
 * Runs once per connection attempt, before `connection` fires.
 * Rejects the socket if token is missing/invalid or user account is not active.
 */
export const socketHandshake = async (
  socket: Socket,
  next: (err?: Error) => void,
): Promise<void> => {
  // Accept the token from any of the three places different client platforms tend to put it
  const token =
    socket.handshake.auth?.token ||
    (socket.handshake.query?.token as string | undefined) ||
    socket.handshake.headers?.authorization?.split(" ")[1];

  if (!token) {
    return next(new Error("No authentication token"));
  }

  try {
    const { user, decoded } = await authenticateToken(token);
    socket.data.user = {
      id: user.id,
      role: user.role,
      iat: decoded.iat,
    } as SocketUser;
    next();
  } catch (error) {
    // A raw jsonwebtoken error (verify-stage failure) means the token itself is
    // bad; a Boom error (resolve-stage failure) means the account is gone/inactive.
    if (Boom.isBoom(error)) {
      next(new Error("Account is deactivated, suspended, or session was revoked"));
    } else {
      next(new Error("Invalid or expired token"));
    }
  }
};

export default socketHandshake;
