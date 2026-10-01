import Boom from "@hapi/boom";
import { IPermissionSnapshot } from "../../interfaces/device.interface";

export const DeviceValidator = {
  ensureChildId(childId: string | null | undefined): string {
    if (!childId) {
      throw Boom.badRequest("Child ID is required.");
    }
    return childId;
  },

  ensurePermissionsPayload(
    permissions: IPermissionSnapshot | null | undefined,
  ): IPermissionSnapshot {
    if (!permissions || typeof permissions !== "object" || Object.keys(permissions).length === 0) {
      throw Boom.badRequest(
        "Permissions payload is required and must contain at least one permission entry.",
      );
    }
    return permissions;
  },

  ensureDeviceProfileFound<T>(profile: T | null | undefined): T {
    if (!profile) {
      throw Boom.notFound("No device profile found for this child.");
    }
    return profile;
  },
};

export default DeviceValidator;
