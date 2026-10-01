import { Socket } from "socket.io";
import Boom from "@hapi/boom";
import { verifyAccessToken, resolveAuthenticatedUser } from "../helpers/auth";
import { Child } from "../models/Child";
import { CHILD_DEVICE_SESSION_PURPOSE } from "../constant/pairing";

export interface SocketUser {
  id: string;
  role: string;
  iat?: number;
}

export interface SocketChild {
  id: string;
  childId: string;
  parentId: string;
  name: string;
}

const resolveSocketChild = async (childId: string | undefined): Promise<SocketChild> => {
  if (!childId) {
    throw Boom.unauthorized("Invalid child identifier in token");
  }

  const child = await Child.findByPk(childId);
  if (!child) {
    throw Boom.unauthorized("Child account not found or no longer active");
  }
  if (!child.isLinked) {
    throw Boom.unauthorized("Child device is not linked");
  }

  return { id: child.id, childId: child.id, parentId: child.parentId, name: child.name };
};

/**
 * Runs once per connection attempt, before `connection` fires. Resolves
 * either a parent/user token (-> socket.data.user, resolved against the
 * `users` table) or a child-device token issued at pairing time
 * (-> socket.data.child, resolved against the `children` table), based on
 * the decoded JWT's `purpose`. Rejects the socket if the token is
 * missing/invalid or the account/device is no longer active.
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

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return next(new Error("Invalid or expired token"));
  }

  try {
    if (decoded.purpose === CHILD_DEVICE_SESSION_PURPOSE) {
      socket.data.child = await resolveSocketChild(decoded.childId ?? decoded.id);
    } else {
      // Re-resolve from DB rather than trusting JWT payload alone
      const user = await resolveAuthenticatedUser(decoded.id);
      socket.data.user = { id: user.id, role: user.role, iat: decoded.iat } as SocketUser;
    }
    next();
  } catch (error) {
    // A Boom error (resolve-stage failure) means the account/device is gone/inactive.
    if (Boom.isBoom(error)) {
      next(new Error("Account is deactivated, suspended, or session was revoked"));
    } else {
      next(new Error("Invalid or expired token"));
    }
  }
};

export default socketHandshake;
