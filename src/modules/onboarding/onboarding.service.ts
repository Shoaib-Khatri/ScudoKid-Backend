import Boom from "@hapi/boom";
import { OnboardingRepository } from "./onboarding.repository";
import {
  IStep1ParentPayload,
  IStep2ChildPayload,
  IOnboardingResponse,
  IOnboardingStatusResponse,
  IPairingCodeResponse,
} from "../../interfaces/onboarding.interface";
import {
  generatePairingCode,
  generateQrCodeDataUrl,
  isPairingCodeExpired,
  getRemainingSeconds,
  PAIRING_CODE_TTL_MS,
  PAIRING_CODE_TTL_SECONDS,
} from "../../helpers/pairing";

/**
 * Step 1: Save parent profile details directly to user record and advance step to 2.
 */
export const saveStep1 = async (
  userId: string,
  payload: IStep1ParentPayload,
): Promise<IOnboardingResponse & { nextStep: number }> => {
  const user = await OnboardingRepository.findUserById(userId);
  if (!user) {
    throw Boom.notFound("User not found");
  }

  // 1. Increment onboarding step to at least Step 2 (Child Details)
  const nextStep = Math.max(user.onboardingStep || 1, 2);

  // 2. Update parent details directly on User model
  const updatedUser = await OnboardingRepository.updateParentDetails(
    userId,
    payload,
    nextStep,
  );

  const safeUser = updatedUser
    ? (updatedUser as any).toJSON()
    : (user as any).toJSON();

  return {
    step: 1,
    nextStep,
    isOnboarded: false,
    user: safeUser,
    message:
      "Parent details saved successfully. Please proceed to Step 2 (Child Details).",
  };
};

/**
 * Step 2: Save child details and mark the initial two-step onboarding as completed.
 */
export const saveStep2 = async (
  userId: string,
  payload: IStep2ChildPayload,
): Promise<IOnboardingResponse & { nextStep: number }> => {
  const user = await OnboardingRepository.findUserById(userId);
  if (!user) {
    throw Boom.notFound("User not found");
  }

  // Verify parent has submitted Step 1 details (phoneNo, relationship, etc.)
  if (!user.phoneNo || !user.relationship) {
    throw Boom.badRequest(
      "Please complete Step 1 (Parent Details) before adding child details.",
    );
  }

  // 1. Create Child record linked to parent user
  const child = await OnboardingRepository.createChild(userId, payload);

  // 2. Mark onboarding completed (Step 3 reserved for future plan purchase)
  const nextStep = 3;
  await OnboardingRepository.updateUserProgress(userId, nextStep, true);

  return {
    step: 2,
    nextStep,
    isOnboarded: true,
    child: (child as any).toJSON(),
    message: "Child details saved successfully. Initial onboarding completed.",
  };
};

/**
 * Get current onboarding status, step index, parent details, and registered children.
 */
export const getStatus = async (
  userId: string,
): Promise<IOnboardingStatusResponse> => {
  const user = await OnboardingRepository.getUserWithChildren(userId);
  if (!user) {
    throw Boom.notFound("User not found");
  }

  const safeUser = (user as any).toJSON();

  return {
    currentStep: user.onboardingStep || 1,
    isOnboarded: Boolean(user.isOnboarded),
    user: safeUser,
    children: user.children
      ? user.children.map((c: any) => (c.toJSON ? c.toJSON() : c))
      : [],
    message: user.isOnboarded
      ? "Onboarding is complete."
      : `Onboarding in progress. Current step: ${user.onboardingStep || 1}.`,
  };
};

/**
 * Retrieves child details and their active 6-character pairing code & QR code (valid for 10 min).
 * Reuses existing code if still valid, or creates a new one.
 */
export const getChildPairingDetails = async (
  parentId: string,
  childId: string,
): Promise<IPairingCodeResponse> => {
  const child = await OnboardingRepository.findChildByIdAndParent(
    childId,
    parentId,
  );
  if (!child) {
    throw Boom.notFound(
      "Child not found or does not belong to the authenticated parent.",
    );
  }

  // If already linked, return status without active pairing code
  if (child.isLinked) {
    return {
      childId: child.id,
      childName: child.name,
      isLinked: true,
      code: null,
      qrCode: null,
      expiresAt: null,
      expiresInSeconds: null,
      linkedAt: child.linkedAt,
      deviceInfo: child.deviceInfo,
    };
  }

  let code = child.pairingCode;
  let expiresAt = child.pairingCodeExpiresAt;

  // If code is missing or expired, generate a fresh one
  if (!code || isPairingCodeExpired(expiresAt)) {
    code = generatePairingCode(6);
    expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
    await OnboardingRepository.updateChildPairingCode(
      child.id,
      code,
      expiresAt,
    );
  }

  const qrPayload = JSON.stringify({
    code,
    childId: child.id,
    childName: child.name,
    parentId,
    expiresAt,
  });

  const qrCode = await generateQrCodeDataUrl(qrPayload);

  return {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    code,
    qrCode,
    expiresAt: expiresAt ?? null,
    expiresInSeconds: getRemainingSeconds(expiresAt),
    linkedAt: null,
    deviceInfo: null,
  };
};

/**
 * Explicitly regenerates a fresh 6-character pairing code & QR code with a new 10-minute validity.
 */
export const regenerateChildPairingCode = async (
  parentId: string,
  childId: string,
): Promise<IPairingCodeResponse> => {
  const child = await OnboardingRepository.findChildByIdAndParent(
    childId,
    parentId,
  );
  if (!child) {
    throw Boom.notFound(
      "Child not found or does not belong to the authenticated parent.",
    );
  }

  if (child.isLinked) {
    throw Boom.badRequest(
      "Child device is already linked. Code regeneration is not applicable.",
    );
  }

  const code = generatePairingCode(6);
  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);

  await OnboardingRepository.updateChildPairingCode(child.id, code, expiresAt);

  const qrPayload = JSON.stringify({
    code,
    childId: child.id,
    childName: child.name,
    parentId,
    expiresAt,
  });

  const qrCode = await generateQrCodeDataUrl(qrPayload);

  return {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    code,
    qrCode,
    expiresAt,
    expiresInSeconds: PAIRING_CODE_TTL_SECONDS,
    linkedAt: null,
    deviceInfo: null,
  };
};

// Function-based service object export
export const OnboardingService = {
  saveStep1,
  saveStep2,
  getStatus,
  getChildPairingDetails,
  regenerateChildPairingCode,
};

export default OnboardingService;
