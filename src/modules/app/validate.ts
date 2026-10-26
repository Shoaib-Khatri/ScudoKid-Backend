import Boom from "@hapi/boom";
import { IInstalledAppPayload } from "../../interfaces/app.interface";

export const AppValidator = {
  /**
   * Asserts that a non-empty apps array was provided for a bulk sync.
   */
  ensureAppsPayload(apps: IInstalledAppPayload[] | null | undefined): IInstalledAppPayload[] {
    if (!Array.isArray(apps) || apps.length === 0) {
      throw Boom.badRequest("At least one installed app must be provided.");
    }
    return apps;
  },

  /**
   * Asserts that a single-app event payload has the minimum required fields.
   */
  ensureAppPayload(
    payload: IInstalledAppPayload | null | undefined,
  ): IInstalledAppPayload {
    if (!payload?.packageName || !payload?.appName) {
      throw Boom.badRequest("packageName and appName are required.");
    }
    return payload;
  },

  /**
   * Asserts that a package name was provided (e.g. for an uninstall event).
   */
  ensurePackageName(packageName: string | null | undefined): string {
    if (!packageName || !packageName.trim()) {
      throw Boom.badRequest("packageName is required.");
    }
    return packageName.trim();
  },

  /**
   * Asserts that an uploaded icon file exists.
   */
  ensureIconFile(file: Express.Multer.File | undefined): Express.Multer.File {
    if (!file) {
      throw Boom.badRequest("Icon file is required.");
    }
    return file;
  },

  /**
   * Asserts that a remote app block payload contains valid packageName and boolean isBlocked.
   */
  ensureBlockAppPayload(payload: { packageName?: string; isBlocked?: boolean }): {
    packageName: string;
    isBlocked: boolean;
  } {
    if (!payload?.packageName || !payload.packageName.trim()) {
      throw Boom.badRequest("packageName is required.");
    }
    if (typeof payload?.isBlocked !== "boolean") {
      throw Boom.badRequest("isBlocked boolean flag is required.");
    }
    return {
      packageName: payload.packageName.trim(),
      isBlocked: payload.isBlocked,
    };
  },
};

export default AppValidator;
