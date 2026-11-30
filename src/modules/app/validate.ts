import Boom from "@hapi/boom";
import {
  IInstalledAppPayload,
  IAppForegroundPayload,
  ISyncAppUsagePayload,
} from "../../interfaces/app.interface";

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

  /**
   * Validates a foreground app change payload.
   */
  ensureForegroundPayload(payload: any): IAppForegroundPayload {
    if (!payload || typeof payload !== "object") {
      throw Boom.badRequest("Invalid foreground app payload.");
    }
    if (payload.isClosed) {
      return {
        packageName: payload.packageName ? String(payload.packageName).trim() : "",
        isClosed: true,
      };
    }
    if (!payload.packageName || !String(payload.packageName).trim()) {
      throw Boom.badRequest("packageName is required when an app is opened.");
    }
    return {
      packageName: String(payload.packageName).trim(),
      appName: payload.appName ? String(payload.appName).trim() : undefined,
      category: payload.category ? String(payload.category).trim() : undefined,
      openedAt: payload.openedAt ? String(payload.openedAt).trim() : undefined,
      isClosed: false,
    };
  },

  /**
   * Validates a sync app usage payload.
   */
  ensureSyncUsagePayload(payload: any): ISyncAppUsagePayload {
    if (!payload || !Array.isArray(payload.apps)) {
      throw Boom.badRequest("apps array is required.");
    }
    return {
      date: payload.date ? String(payload.date).trim() : undefined,
      apps: payload.apps.map((a: any) => {
        if (!a || !a.packageName || typeof a.usageSeconds !== "number") {
          throw Boom.badRequest("Each app must include packageName and numeric usageSeconds.");
        }
        return {
          packageName: String(a.packageName).trim(),
          appName: a.appName ? String(a.appName).trim() : undefined,
          usageSeconds: Math.max(0, Math.floor(a.usageSeconds)),
          launchCount: typeof a.launchCount === "number" ? Math.max(0, Math.floor(a.launchCount)) : undefined,
          date: a.date ? String(a.date).trim() : undefined,
        };
      }),
    };
  },

  /**
   * Validates query params for a per-app usage history lookup.
   */
  ensureUsageHistoryQuery(
    packageName: unknown,
    days: unknown,
  ): { packageName: string; days: number } {
    if (!packageName || !String(packageName).trim()) {
      throw Boom.badRequest("packageName query param is required.");
    }
    const parsedDays = days !== undefined ? Number(days) : 7;
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 90) {
      throw Boom.badRequest("days must be an integer between 1 and 90.");
    }
    return {
      packageName: String(packageName).trim(),
      days: parsedDays,
    };
  },
};

export default AppValidator;
