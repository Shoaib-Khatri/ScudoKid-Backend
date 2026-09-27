import Boom from "@hapi/boom";
import { verifyAccessToken, ITokenPayload } from "../../helpers/auth";

export const PairingValidator = {
  /**
   * Asserts that a pairing code was provided and returns the normalized code.
   */
  ensurePairingCode(code: string): string {
    const clean = (code || "").trim().toUpperCase();
    if (!clean) {
      throw Boom.badRequest("Pairing code is required.");
    }
    return clean;
  },

  /**
   * Asserts that a child was found with the given pairing code.
   */
  ensureChildByCode<T>(child: T | null | undefined): T {
    if (!child) {
      throw Boom.notFound(
        "Invalid pairing code. Please verify the code or ask the parent to generate a new one.",
      );
    }
    return child;
  },

  /**
   * Asserts that the child device is not already paired.
   */
  ensureChildNotAlreadyLinked(isLinked: boolean | null | undefined): void {
    if (isLinked) {
      throw Boom.badRequest("This child device is already paired and linked.");
    }
  },

  /**
   * Asserts that the pairing code has not expired.
   */
  ensurePairingCodeNotExpired(isExpired: boolean): void {
    if (isExpired) {
      throw Boom.badRequest(
        "This pairing code has expired. Please ask the parent to click 'Regenerate' for a fresh code.",
      );
    }
  },

  /**
   * Asserts that a pairing session token was provided.
   */
  ensurePairingTokenPresent(token: string | null | undefined): string {
    if (!token) {
      throw Boom.unauthorized("Pairing session token is required.");
    }
    return token;
  },

  /**
   * Decodes and verifies the pairing session token, throwing an unauthorized error if invalid or expired.
   */
  decodePairingToken(token: string): ITokenPayload {
    try {
      return verifyAccessToken(token);
    } catch {
      throw Boom.unauthorized("Invalid or expired pairing session token.");
    }
  },

  /**
   * Asserts that the token purpose matches the pairing session purpose.
   */
  ensureTokenPurpose(purpose: string | undefined, expectedPurpose: string): void {
    if (purpose !== expectedPurpose) {
      throw Boom.unauthorized("Invalid pairing session token purpose.");
    }
  },

  /**
   * Asserts that the token is bound to the correct child ID.
   */
  ensureTokenMatchesChild(tokenChildId: string | undefined, expectedChildId: string): void {
    if (tokenChildId !== expectedChildId) {
      throw Boom.unauthorized("Pairing session token does not match the pairing code.");
    }
  },

  /**
   * Asserts that the token is bound to the hash of the pairing code.
   */
  ensureTokenMatchesCodeHash(tokenCodeHash: string | undefined, expectedCodeHash: string): void {
    if (!tokenCodeHash || tokenCodeHash !== expectedCodeHash) {
      throw Boom.unauthorized("Pairing session token does not match the pairing code.");
    }
  },

  /**
   * Asserts that a child belongs to the requesting parent and returns the non-null child.
   */
  ensureChildBelongsToParent<T>(child: T | null | undefined): T {
    if (!child) {
      throw Boom.notFound("Child not found or does not belong to the authenticated parent.");
    }
    return child;
  },

  /**
   * Asserts that the child's device is currently paired before unpairing.
   */
  ensureChildIsPaired(isLinked: boolean | null | undefined): void {
    if (!isLinked) {
      throw Boom.badRequest("This child's device is not currently paired.");
    }
  },
};

export default PairingValidator;
