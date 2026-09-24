import Boom from "@hapi/boom";
import { OnboardingRepository } from "./onboarding.repository";
import { ChildInstance } from "../../models/Child";
import {
  IStep1ParentPayload,
  IStep2ChildPayload,
  IOnboardingResponse,
  IOnboardingStatusResponse,
} from "../../interfaces/onboarding.interface";
import { IPairingCodeResponse } from "../../interfaces/pairing.interface";
import { generatePairingCode, generateQrCodeDataUrl } from "../../helpers/pairing";
import { isExpired, remainingSeconds } from "../../helpers/time";
import { PAIRING_CODE_TTL_MS, PAIRING_CODE_TTL_SECONDS } from "../../constant/pairing";
import { ONBOARDING_STEP } from "../../constant/onboarding";
import { toSafeUser } from "../../helpers/auth";

/**
 * Step 1: Save parent profile details directly to user record and advance step to 2.
 */
export const saveStep1 = async (
  userId: string,
  payload: IStep1ParentPayload,
): Promise<IOnboardingResponse & { nextStep: number }> => {
  const user = await OnboardingRepository.findUserOrThrow(userId);

  // 1. Increment onboarding step to at least Step 2 (Child Details)
  const nextStep = Math.max(user.onboardingStep || ONBOARDING_STEP.PARENT, ONBOARDING_STEP.CHILD);

  // 2. Update parent details directly on User model
  const updatedUser = await OnboardingRepository.updateParentDetails(userId, payload, nextStep);

  return {
    step: 1,
    nextStep,
    isOnboarded: false,
    user: toSafeUser(updatedUser || user),
    message: "Parent details saved successfully. Please proceed to Step 2 (Child Details).",
  };
};

/**
 * Step 2: Save child details and mark the initial two-step onboarding as completed.
 */
export const saveStep2 = async (
  userId: string,
  payload: IStep2ChildPayload,
): Promise<IOnboardingResponse & { nextStep: number }> => {
  const user = await OnboardingRepository.findUserOrThrow(userId);

  // Verify parent has submitted Step 1 details (phoneNo, relationship, etc.)
  if (!user.phoneNo || !user.relationship) {
    throw Boom.badRequest("Please complete Step 1 (Parent Details) before adding child details.");
  }

  // 1. Create Child record linked to parent user
  const child = await OnboardingRepository.createChild(userId, payload);

  // 2. Mark onboarding completed (Step 3 reserved for future plan purchase)
  const nextStep = ONBOARDING_STEP.COMPLETE;
  await OnboardingRepository.updateUserProgress(userId, nextStep, true);

  return {
    step: 2,
    nextStep,
    isOnboarded: true,
    child: child.toJSON(),
    message: "Child details saved successfully. Initial onboarding completed.",
  };
};

/**
 * Get current onboarding status, step index, parent details, and registered children.
 */
export const getStatus = async (userId: string): Promise<IOnboardingStatusResponse> => {
  const user = await OnboardingRepository.getUserWithChildren(userId);
  if (!user) {
    throw Boom.notFound("User not found");
  }

  return {
    currentStep: user.onboardingStep || 1,
    isOnboarded: Boolean(user.isOnboarded),
    user: toSafeUser(user),
    children: (user.children ?? []).map((child) => child.toJSON()),
    message: user.isOnboarded
      ? "Onboarding is complete."
      : `Onboarding in progress. Current step: ${user.onboardingStep || 1}.`,
  };
};

/**
 * Returns the child's still-valid pairing code, generating a fresh one if
 * missing or expired.
 */
const getOrCreateChildPairingCode = async (
  child: ChildInstance,
): Promise<{ code: string; expiresAt: Date }> => {
  if (child.pairingCode && !isExpired(child.pairingCodeExpiresAt, true)) {
    return { code: child.pairingCode, expiresAt: child.pairingCodeExpiresAt as Date };
  }

  const code = generatePairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
  await OnboardingRepository.updateChildPairingCode(child.id, code, expiresAt);
  return { code, expiresAt };
};

/**
 * Builds the QR code payload and standard pairing-code response shape shared
 * by both the "get or reuse" and "force regenerate" flows.
 */
const buildPairingCodeResponse = async (
  child: ChildInstance,
  parentId: string,
  code: string,
  expiresAt: Date,
  expiresInSeconds: number,
): Promise<IPairingCodeResponse> => {
  const qrPayload = JSON.stringify({
    code,
    childId: child.id,
    childName: child.name,
    parentId,
    expiresAt,
  });

  return {
    childId: child.id,
    childName: child.name,
    isLinked: false,
    code,
    qrCode: await generateQrCodeDataUrl(qrPayload),
    expiresAt,
    expiresInSeconds,
    linkedAt: null,
    deviceInfo: null,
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
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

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

  const { code, expiresAt } = await getOrCreateChildPairingCode(child);
  return buildPairingCodeResponse(child, parentId, code, expiresAt, remainingSeconds(expiresAt));
};

/**
 * Explicitly regenerates a fresh 6-character pairing code & QR code with a new 10-minute validity.
 */
export const regenerateChildPairingCode = async (
  parentId: string,
  childId: string,
): Promise<IPairingCodeResponse> => {
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  if (child.isLinked) {
    throw Boom.badRequest("Child device is already linked. Code regeneration is not applicable.");
  }

  const code = generatePairingCode();
  const expiresAt = new Date(Date.now() + PAIRING_CODE_TTL_MS);
  await OnboardingRepository.updateChildPairingCode(child.id, code, expiresAt);

  return buildPairingCodeResponse(child, parentId, code, expiresAt, PAIRING_CODE_TTL_SECONDS);
};

// Function-based service object export
export const OnboardingService = {
  saveStep1,
  saveStep2,
  getStatus,
  getChildPairingDetails,
  regenerateChildPairingCode,
};
