import Boom from "@hapi/boom";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import {
  isPairingCodeExpired,
  hashPairingCode,
} from "../../helpers/pairing";
import { emitToUser } from "../../socket";
import { signAccessToken, verifyAccessToken } from "../../helpers/auth";
import {
  IPairingInitiatePayload,
  IPairingInitiateResponse,
  IPairingConfirmPayload,
} from "../../interfaces/onboarding.interface";

const PAIRING_SESSION_TTL_SECONDS = 600;

/**
 * 1. Called when child app enters or scans pairing code.
 * Immediately notifies parent's connected web portal with "child:pairing_started" event so
 * the parent's portal displays a live loading spinner ("Pairing with Shoaib's device...").
 * Returns a short-lived pairing-session token that must be presented to `/confirm`.
 */
export const initiatePairing = async (
  payload: IPairingInitiatePayload,
): Promise<IPairingInitiateResponse> => {
  const cleanCode = (payload.code || "").trim().toUpperCase();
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

  if (isPairingCodeExpired(child.pairingCodeExpiresAt)) {
    throw Boom.badRequest(
      "This pairing code has expired. Please ask the parent to click 'Regenerate' for a fresh code.",
    );
  }

  // Real-time broadcast to the parent's private socket room
  emitToUser(child.parentId, "child:pairing_started", {
    childId: child.id,
    childName: child.name,
    status: "pairing",
    deviceInfo: payload.deviceInfo || null,
    timestamp: new Date().toISOString(),
    message: `Pairing in progress with ${child.name}'s device...`,
  });

  // Short-lived, code-bound session token that /confirm must present
  const pairingToken = signAccessToken(
    {
      id: child.id,
      childId: child.id,
      parentId: child.parentId,
      name: child.name,
      purpose: "pairing_session",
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
const verifyPairingToken = (
  pairingToken: string,
  childId: string,
  cleanCode: string,
): void => {
  if (!pairingToken) {
    throw Boom.unauthorized("Pairing session token is required.");
  }

  let decoded;
  try {
    decoded = verifyAccessToken(pairingToken);
  } catch {
    throw Boom.unauthorized("Invalid or expired pairing session token.");
  }

  if (decoded.purpose !== "pairing_session") {
    throw Boom.unauthorized("Invalid pairing session token purpose.");
  }

  if (decoded.childId !== childId) {
    throw Boom.unauthorized(
      "Pairing session token does not match the pairing code.",
    );
  }

  if (!decoded.codeHash || decoded.codeHash !== hashPairingCode(cleanCode)) {
    throw Boom.unauthorized(
      "Pairing session token does not match the pairing code.",
    );
  }
};

/**
 * 2. Called to finalize device pairing and store device metadata.
 * Marks child as linked, clears consumed pairing code, and emits "child:pairing_success"
 * to the parent's web portal to transition the UI to "Linked ✅".
 */
export const confirmPairing = async (
  payload: IPairingConfirmPayload,
): Promise<{
  success: boolean;
  token: string;
  child: {
    id: string;
    name: string;
    parentId: string;
    isLinked: boolean;
    linkedAt?: Date | null;
    deviceInfo?: Record<string, any> | null;
  };
  message: string;
}> => {
  const cleanCode = (payload.code || "").trim().toUpperCase();
  if (!cleanCode) {
    throw Boom.badRequest("Pairing code is required.");
  }

  const child = await OnboardingRepository.findChildByPairingCode(cleanCode);
  if (!child) {
    throw Boom.notFound(
      "Invalid pairing code. Please verify the code or ask the parent to generate a new one.",
    );
  }

  // Binding: only a device that called /initiate (and received a pairing-session
  // token bound to this exact code/child) may finalize.
  verifyPairingToken(payload.pairingToken, child.id, cleanCode);

  if (child.isLinked) {
    throw Boom.badRequest("This child device is already paired and linked.");
  }

  if (isPairingCodeExpired(child.pairingCodeExpiresAt)) {
    throw Boom.badRequest(
      "This pairing code has expired. Please ask the parent to click 'Regenerate' for a fresh code.",
    );
  }

  const deviceInfo = payload.deviceInfo || {};

  // 1. Mark child linked in database and clear code
  const updatedChild = await OnboardingRepository.linkChildDevice(
    child.id,
    deviceInfo,
  );

  // 2. Issue child authentication JWT token for child app
  const token = signAccessToken(
    {
      id: child.id,
      childId: child.id,
      parentId: child.parentId,
      name: child.name,
      role: "child",
      purpose: "child_device_session",
    },
    "365d",
  );

  // 3. Emit real-time success event to parent web portal
  emitToUser(child.parentId, "child:pairing_success", {
    childId: child.id,
    childName: child.name,
    status: "connected",
    isLinked: true,
    linkedAt: updatedChild?.linkedAt || new Date(),
    deviceInfo,
    timestamp: new Date().toISOString(),
    message: `${child.name}'s device has been linked successfully!`,
  });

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
export const unpairChild = async (
  parentId: string,
  childId: string,
): Promise<{
  childId: string;
  childName: string;
  isLinked: boolean;
  message: string;
}> => {
  const child = await OnboardingRepository.findChildByIdAndParent(
    childId,
    parentId,
  );
  if (!child) {
    throw Boom.notFound(
      "Child not found or does not belong to the authenticated parent.",
    );
  }

  if (!child.isLinked) {
    throw Boom.badRequest("This child's device is not currently paired.");
  }

  await OnboardingRepository.unlinkChildDevice(child.id);

  emitToUser(child.parentId, "child:device_unpaired", {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    timestamp: new Date().toISOString(),
    message: `${child.name}'s device has been unpaired.`,
  });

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

export default PairingService;
