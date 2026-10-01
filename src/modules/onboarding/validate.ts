import Boom from "@hapi/boom";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const OnboardingValidator = {
  /**
   * Asserts that a given ID string is a valid UUID format before querying the database.
   */
  ensureValidUuid(id: string, fieldName = "Child ID"): void {
    if (!id || !UUID_REGEX.test(id)) {
      throw Boom.badRequest(`${fieldName} must be a valid UUID`);
    }
  },

  /**
   * Asserts that a user has completed Step 1 (Parent Details) before proceeding to Step 2.
   */
  ensureStep1Completed(user: { phoneNo?: string | null; relationship?: string | null }): void {
    if (!user.phoneNo || !user.relationship) {
      throw Boom.badRequest("Please complete Step 1 (Parent Details) before adding child details.");
    }
  },

  /**
   * Asserts that a user exists and returns the non-null user.
   */
  ensureUserExists<T>(user: T | null | undefined, message = "User not found"): T {
    if (!user) {
      throw Boom.notFound(message);
    }
    return user;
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
   * Asserts that the child device is not already linked before regenerating a code.
   */
  ensureChildDeviceNotLinked(isLinked: boolean | null | undefined): void {
    if (isLinked) {
      throw Boom.badRequest("Child device is already linked. Code regeneration is not applicable.");
    }
  },
};

export default OnboardingValidator;
