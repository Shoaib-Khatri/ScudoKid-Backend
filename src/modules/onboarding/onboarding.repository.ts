import { User } from "../../models/User";
import { Child } from "../../models/Child";
import {
  IStep1ParentPayload,
  IStep2ChildPayload,
} from "../../interfaces/onboarding.interface";

export class OnboardingRepository {
  /**
   * Finds a user by primary key ID.
   */
  static async findUserById(userId: string): Promise<User | null> {
    return User.findByPk(userId);
  }

  /**
   * Updates parent profile details directly in the users table.
   */
  static async updateParentDetails(
    userId: string,
    payload: IStep1ParentPayload,
    nextStep: number,
  ): Promise<User | null> {
    const updateFields: Partial<User> = {
      name: payload.parentName,
      phoneNo: payload.phoneNo,
      country: payload.country,
      city: payload.city,
      relationship: payload.relationship,
      onboardingStep: nextStep,
    };

    if (payload.image !== undefined) {
      updateFields.image = payload.image;
    }

    await User.update(updateFields, { where: { id: userId } });
    return User.findByPk(userId);
  }

  /**
   * Updates a user's onboarding step and completed flag.
   */
  static async updateUserProgress(
    userId: string,
    onboardingStep: number,
    isOnboarded?: boolean,
  ): Promise<void> {
    const updateData: Partial<User> = { onboardingStep };
    if (typeof isOnboarded === "boolean") {
      updateData.isOnboarded = isOnboarded;
    }
    await User.update(updateData, { where: { id: userId } });
  }

  /**
   * Creates a new child profile linked to the parent.
   */
  static async createChild(
    parentId: string,
    payload: IStep2ChildPayload,
  ): Promise<Child> {
    return Child.create({
      parentId,
      name: payload.childName,
      dob: payload.dob,
      gender: payload.gender,
      phoneNo: payload.phoneNo ?? null,
      image: payload.image ?? null,
    });
  }

  /**
   * Finds all children belonging to a parent.
   */
  static async findChildrenByParent(parentId: string): Promise<Child[]> {
    return Child.findAll({
      where: { parentId },
      order: [["createdAt", "ASC"]],
    });
  }

  /**
   * Retrieves complete user with their registered children.
   */
  static async getUserWithChildren(userId: string): Promise<User | null> {
    return User.findByPk(userId, {
      include: [{ model: Child, as: "children" }],
    });
  }
}

export default OnboardingRepository;
