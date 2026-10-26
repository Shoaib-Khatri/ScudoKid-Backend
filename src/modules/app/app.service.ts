import { AppRepository } from "./app.repository";
import { AppValidator } from "./validate";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import { InstalledAppInstance } from "../../models/InstalledApp";
import {
  IInstalledAppPayload,
  ISyncInstalledAppsResponse,
  IInstalledAppsListResponse,
  IUploadAppIconResponse,
} from "../../interfaces/app.interface";
import { processAppIcons, saveAppIcon, saveBinaryAppIcon } from "../../helpers/iconStorage";

const emitAppInstalled = (parentId: string, payload: Record<string, unknown>): void => {
  if (!parentId) return;
  emitToUser(parentId, SOCKET_EVENTS.APP_INSTALLED, payload);
};

const emitAppUninstalled = (parentId: string, payload: Record<string, unknown>): void => {
  if (!parentId) return;
  emitToUser(parentId, SOCKET_EVENTS.APP_UNINSTALLED, payload);
};

const emitAppsSynced = (parentId: string, payload: Record<string, unknown>): void => {
  if (!parentId) return;
  emitToUser(parentId, SOCKET_EVENTS.APPS_SYNCED, payload);
};

/**
 * Child device uploads its full installed-apps list (first launch, or a
 * periodic full resync). Reconciles against what's stored and notifies the
 * parent with a summary — not a per-app event, to avoid flooding the parent
 * portal when hundreds of apps are reported at once.
 */
export const syncInstalledApps = async (
  childId: string,
  parentId: string,
  childName: string,
  apps: IInstalledAppPayload[],
): Promise<ISyncInstalledAppsResponse> => {
  const validApps = AppValidator.ensureAppsPayload(apps);
  const processedApps = await processAppIcons(validApps);
  const { added, updated, removed, missingIcons } = await AppRepository.syncInstalledApps(
    childId,
    processedApps,
  );

  emitAppsSynced(parentId, {
    childId,
    childName,
    total: validApps.length,
    added,
    updated,
    removed,
    missingIconsCount: missingIcons.length,
    timestamp: new Date().toISOString(),
    message: `${childName}'s installed apps list was synced.`,
  });

  return {
    childId,
    total: validApps.length,
    added,
    updated,
    removed,
    missingIcons,
    message: "Installed apps synced successfully.",
  };
};

export const getInstalledApps = async (childId: string): Promise<IInstalledAppsListResponse> => {
  const apps = await AppRepository.findActiveAppsByChild(childId);
  const serialized = apps.map((app) => app.toJSON() as unknown as IInstalledAppsListResponse["apps"][number]);

  return {
    childId,
    total: serialized.length,
    apps: serialized,
    message:
      serialized.length > 0
        ? "Installed apps retrieved successfully."
        : "No installed apps have been reported yet.",
  };
};

export const getChildInstalledApps = async (
  parentId: string,
  childId: string,
): Promise<IInstalledAppsListResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  return getInstalledApps(childId);
};

/**
 * Called from the "app:installed" socket event the child app emits the
 * instant its OS package-added broadcast fires. Notifies the parent in
 * real time with the specific app that was installed.
 */
export const recordAppInstalled = async (
  childId: string,
  parentId: string,
  childName: string,
  rawPayload: IInstalledAppPayload,
): Promise<InstalledAppInstance> => {
  const payload = AppValidator.ensureAppPayload(rawPayload);
  if (payload.icon) {
    const iconUrl = await saveAppIcon(payload.packageName, payload.icon);
    payload.icon = iconUrl ?? undefined;
  }
  const app = await AppRepository.upsertSingleApp(childId, payload);

  emitAppInstalled(parentId, {
    childId,
    childName,
    packageName: payload.packageName,
    appName: payload.appName,
    timestamp: new Date().toISOString(),
    message: `${childName} installed ${payload.appName}.`,
  });

  return app;
};

/**
 * Called from the "app:uninstalled" socket event the child app emits the
 * instant its OS package-removed broadcast fires. Notifies the parent in
 * real time that the app was removed.
 */
export const recordAppUninstalled = async (
  childId: string,
  parentId: string,
  childName: string,
  rawPackageName: string | undefined,
): Promise<void> => {
  const packageName = AppValidator.ensurePackageName(rawPackageName);
  const app = await AppRepository.markAppUninstalled(childId, packageName);

  emitAppUninstalled(parentId, {
    childId,
    childName,
    packageName,
    appName: app?.appName,
    timestamp: new Date().toISOString(),
    message: `${childName} uninstalled ${app?.appName || "an app"}.`,
  });
};

/**
 * Saves a binary icon file uploaded for an app package, attaches it to the database,
 * and returns the resulting public URL.
 */
export const uploadAppIcon = async (
  childId: string,
  rawPackageName: string | undefined,
  file: Express.Multer.File | undefined,
): Promise<IUploadAppIconResponse> => {
  const packageName = AppValidator.ensurePackageName(rawPackageName);
  AppValidator.ensureIconFile(file);

  const iconUrl = await saveBinaryAppIcon(packageName, file!);
  await AppRepository.updateAppIconByPackage(packageName, iconUrl);

  return {
    packageName,
    iconUrl,
    message: `Icon for ${packageName} uploaded successfully.`,
  };
};

export const AppService = {
  syncInstalledApps,
  getInstalledApps,
  getChildInstalledApps,
  recordAppInstalled,
  recordAppUninstalled,
  uploadAppIcon,
};

export default AppService;
