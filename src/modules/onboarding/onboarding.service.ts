import Boom from "@hapi/boom";
import { OnboardingRepository } from "./onboarding.repository";
import {
  IStep1ParentPayload,
  IStep2ChildPayload,
  IOnboardingResponse,
  IOnboardingStatusResponse,
} from "../../interfaces/onboarding.interface";

export class OnboardingService {
  /**
   * Step 1: Save parent profile details directly to user record and advance step to 2.
   */
  static async saveStep1(
    userId: string,
    payload: IStep1ParentPayload,
  ): Promise<IOnboardingResponse & { nextStep: number }> {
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

    const safeUser = updatedUser ? updatedUser.toJSON() : user.toJSON();

    return {
      step: 1,
      nextStep,
      isOnboarded: false,
      user: safeUser,
      message:
        "Parent details saved successfully. Please proceed to Step 2 (Child Details).",
    };
  }

  /**
   * Step 2: Save child details and mark the initial two-step onboarding as completed.
   */
  static async saveStep2(
    userId: string,
    payload: IStep2ChildPayload,
  ): Promise<IOnboardingResponse & { nextStep: number }> {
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
      child: child.toJSON(),
      message:
        "Child details saved successfully. Initial onboarding completed.",
    };
  }

  /**
   * Get current onboarding status, step index, parent details, and registered children.
   */
  static async getStatus(userId: string): Promise<IOnboardingStatusResponse> {
    const user = await OnboardingRepository.getUserWithChildren(userId);
    if (!user) {
      throw Boom.notFound("User not found");
    }

    const safeUser = user.toJSON();

    return {
      currentStep: user.onboardingStep || 1,
      isOnboarded: Boolean(user.isOnboarded),
      user: safeUser,
      children: user.children ? user.children.map((c: any) => c.toJSON()) : [],
      message: user.isOnboarded
        ? "Onboarding is complete."
        : `Onboarding in progress. Current step: ${user.onboardingStep || 1}.`,
    };
  }
}

export default OnboardingService;
