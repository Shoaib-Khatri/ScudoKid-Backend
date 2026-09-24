import Boom from "@hapi/boom";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { ChildInstance } from "../../models/Child";
import { hashPairingCode } from "../../helpers/pairing";
import { isExpired } from "../../helpers/time";
import { emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import { signAccessToken, verifyAccessToken } from "../../helpers/auth";
import {
  PAIRING_SESSION_TTL_SECONDS,
  CHILD_DEVICE_TOKEN_TTL,
  PAIRING_SESSION_PURPOSE,
  CHILD_DEVICE_SESSION_PURPOSE,
} from "../../constant/pairing";
import {
  IPairingInitiatePayload,
  IPairingInitiateResponse,
  IPairingConfirmPayload,
  IPairingConfirmResponse,
  IUnpairResponse,
} from "../../interfaces/pairing.interface";

/**
 * Normalizes a pairing code and resolves it to its (not-yet-linked, not-expired)
 * child, or throws the appropriate Boom error. Shared by initiate and confirm,
 * which both need this exact guard before doing their own next step.
 */
const resolveCodeForPairing = async (
  rawCode: string,
): Promise<{ child: ChildInstance; cleanCode: string }> => {
  const cleanCode = (rawCode || "").trim().toUpperCase();
  if (!cleanCode) {
    throw Boom.badRequest("Pairing code is required.");
  }

  const child = await OnboardingRepository.findChildByPairingCode(cleanCode);
  if (!child) {
    throw Boom.notFound(
      "Invalid pairing code. Please verify the code or ask the parent to generate a new one.",
    );
  }

  if (child.isLinked) {
    throw Boom.badRequest("This child device is already paired and linked.");
  }

  if (isExpired(child.pairingCodeExpiresAt, true)) {
    throw Boom.badRequest(
      "This pairing code has expired. Please ask the parent to click 'Regenerate' for a fresh code.",
    );
  }

  return { child, cleanCode };
};

const emitPairingStarted = (child: ChildInstance, deviceInfo?: Record<string, any>): void => {
  emitToUser(child.parentId, SOCKET_EVENTS.PAIRING_STARTED, {
    childId: child.id,
    childName: child.name,
    status: "pairing",
    deviceInfo: deviceInfo || null,
    timestamp: new Date().toISOString(),
    message: `Pairing in progress with ${child.name}'s device...`,
  });
};

const emitPairingSuccess = (
  child: ChildInstance,
  linkedAt: Date | null | undefined,
  deviceInfo: Record<string, any>,
): void => {
  emitToUser(child.parentId, SOCKET_EVENTS.PAIRING_SUCCESS, {
    childId: child.id,
    childName: child.name,
    status: "connected",
    isLinked: true,
    linkedAt: linkedAt || new Date(),
    deviceInfo,
    timestamp: new Date().toISOString(),
    message: `${child.name}'s device has been linked successfully!`,
  });
};

const emitDeviceUnpaired = (child: ChildInstance): void => {
  emitToUser(child.parentId, SOCKET_EVENTS.DEVICE_UNPAIRED, {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    timestamp: new Date().toISOString(),
    message: `${child.name}'s device has been unpaired.`,
  });
};

/**
 * 1. Called when child app enters or scans pairing code.
 * Immediately notifies parent's connected web portal with a "pairing_started" event so
 * the parent's portal displays a live loading spinner ("Pairing with Shoaib's device...").
 * Returns a short-lived pairing-session token that must be presented to `/confirm`.
 */
export const initiatePairing = async (
  payload: IPairingInitiatePayload,
): Promise<IPairingInitiateResponse> => {
  const { child, cleanCode } = await resolveCodeForPairing(payload.code);

  emitPairingStarted(child, payload.deviceInfo);

  // Short-lived, code-bound session token that /confirm must present
  const pairingToken = signAccessToken(
    {
      id: child.id,
      childId: child.id,
      parentId: child.parentId,
      name: child.name,
      purpose: PAIRING_SESSION_PURPOSE,
      codeHash: hashPairingCode(cleanCode),
    },
    `${PAIRING_SESSION_TTL_SECONDS}s`,
  );

  return {
    valid: true,
    childId: child.id,
    childName: child.name,
    pairingToken,
    expiresInSeconds: PAIRING_SESSION_TTL_SECONDS,
    message: `Pairing initiated with ${child.name}. Code is valid.`,
  };
};

/**
 * Validates that a pairing-session token is valid, belongs to the child matched by
 * the supplied code, and is bound to the exact same code.
 */
const verifyPairingToken = (pairingToken: string, childId: string, cleanCode: string): void => {
  if (!pairingToken) {
    throw Boom.unauthorized("Pairing session token is required.");
  }

  let decoded;
  try {
    decoded = verifyAccessToken(pairingToken);
  } catch {
    throw Boom.unauthorized("Invalid or expired pairing session token.");
  }

  if (decoded.purpose !== PAIRING_SESSION_PURPOSE) {
    throw Boom.unauthorized("Invalid pairing session token purpose.");
  }

  if (decoded.childId !== childId) {
    throw Boom.unauthorized("Pairing session token does not match the pairing code.");
  }

  if (!decoded.codeHash || decoded.codeHash !== hashPairingCode(cleanCode)) {
    throw Boom.unauthorized("Pairing session token does not match the pairing code.");
  }
};

const signChildDeviceToken = (child: ChildInstance): string =>
  signAccessToken(
    {
      id: child.id,
      childId: child.id,
      parentId: child.parentId,
      name: child.name,
      role: "child",
      purpose: CHILD_DEVICE_SESSION_PURPOSE,
    },
    CHILD_DEVICE_TOKEN_TTL,
  );

/**
 * 2. Called to finalize device pairing and store device metadata.
 * Marks child as linked, clears consumed pairing code, and emits "pairing_success"
 * to the parent's web portal to transition the UI to "Linked ✅".
 */
export const confirmPairing = async (
  payload: IPairingConfirmPayload,
): Promise<IPairingConfirmResponse> => {
  const { child, cleanCode } = await resolveCodeForPairing(payload.code);

  // Binding: only a device that called /initiate (and received a pairing-session
  // token bound to this exact code/child) may finalize.
  verifyPairingToken(payload.pairingToken, child.id, cleanCode);

  const deviceInfo = payload.deviceInfo || {};

  // 1. Mark child linked in database and clear code
  const updatedChild = await OnboardingRepository.linkChildDevice(child.id, deviceInfo);

  // 2. Issue child authentication JWT token for child app
  const token = signChildDeviceToken(child);

  // 3. Emit real-time success event to parent web portal
  emitPairingSuccess(child, updatedChild?.linkedAt, deviceInfo);

  return {
    success: true,
    token,
    child: {
      id: child.id,
      name: child.name,
      parentId: child.parentId,
      isLinked: true,
      linkedAt: updatedChild?.linkedAt,
      deviceInfo,
    },
    message: `Device successfully paired to ${child.name}'s profile.`,
  };
};

/**
 * 3. Parent-initiated unpair: removes the linked device from a child.
 * Does NOT invalidate previously issued child JWTs (stateless by design);
 * the child app re-checks `isLinked` on its next request.
 */
export const unpairChild = async (parentId: string, childId: string): Promise<IUnpairResponse> => {
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  if (!child.isLinked) {
    throw Boom.badRequest("This child's device is not currently paired.");
  }

  await OnboardingRepository.unlinkChildDevice(child.id);

  emitDeviceUnpaired(child);

  return {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    message: `${child.name}'s device has been unpaired successfully.`,
  };
};

export const PairingService = {
  initiatePairing,
  confirmPairing,
  unpairChild,
};
