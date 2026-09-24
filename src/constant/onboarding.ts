/**
 * Onboarding step indices, in order. Step 3 is reserved for a future
 * plan-purchase step and simply marks onboarding as complete for now.
 */
export const ONBOARDING_STEP = {
  PARENT: 1,
  CHILD: 2,
  COMPLETE: 3,
} as const;
