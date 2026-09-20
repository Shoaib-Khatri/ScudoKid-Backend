import { Socket } from "socket.io";
import { resolveAuthenticatedUser } from "../middleware/auth.middleware";
import { verifyAccessToken, ITokenPayload } from "../helpers/auth";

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

  let decoded: ITokenPayload;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return next(new Error("Invalid or expired token"));
  }

  if (!decoded || !decoded.id) {
    return next(new Error("Invalid or expired token"));
  }

  try {
    // Re-resolve from DB rather than trusting JWT payload alone
    const user = await resolveAuthenticatedUser(decoded.id, decoded.iat);
    socket.data.user = {
      id: user.id,
      role: user.role ?? "",
      iat: decoded.iat,
    } as SocketUser;
    next();
  } catch {
    next(
      new Error("Account is deactivated, suspended, or session was revoked"),
    );
  }
};

export default socketHandshake;
