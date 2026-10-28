import { AppRepository } from "./app.repository";
import { AppValidator } from "./validate";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { emitToUser, emitToDevice } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import { InstalledApp, InstalledAppInstance } from "../../models/InstalledApp";
import {
  IInstalledAppPayload,
  ISyncInstalledAppsResponse,
  IInstalledAppsListResponse,
  IUploadAppIconResponse,
  IBlockAppResponse,
} from "../../interfaces/app.interface";
import {
  processAppIcons,
  saveAppIcon,
  saveBinaryAppIcon,
  hasAppIcon,
  getAppIconUrl,
} from "../../helpers/iconStorage";
import { FirebaseService } from "../../services/firebase.service";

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
  const toBackfill: Array<{ id: string; icon: string }> = [];

  const serialized = apps.map((app) => {
    const raw = app.toJSON() as unknown as IInstalledAppsListResponse["apps"][number];
    let icon = raw.icon || null;

    // If icon is missing in database record, check if it's cached on disk
    if (!icon && hasAppIcon(raw.packageName)) {
      icon = getAppIconUrl(raw.packageName);
      toBackfill.push({ id: raw.id, icon });
    }

    return {
      ...raw,
      icon,
      iconUrl: icon, // Explicitly provide both `icon` and `iconUrl` so all frontend/mobile clients receive the icon URL
    };
  });

  // Asynchronously backfill discovered icons in the database
  if (toBackfill.length > 0) {
    Promise.all(
      toBackfill.map(({ id, icon }) =>
        InstalledApp.update({ icon }, { where: { id } }).catch(() => {}),
      ),
    ).catch(() => {});
  }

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
  _childId: string,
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

/**
 * Remotely blocks or unblocks an app on a child's device.
 * Ensures:
 * 1. Checks that child belongs to parent.
 * 2. Persists the block status to database.
 * 3. Instant Socket dispatch to the child device (if app is foreground and connected).
 * 4. High-Priority FCM silent data push to child device (wakes up phone if screen is off,
 *    or queues in Google cloud with TTL if phone is turned off).
 * 5. Emits real-time update to parent socket room so all parent sessions stay in sync.
 */
export const blockApp = async (
  parentId: string,
  childId: string,
  rawPackageName: string,
  isBlocked: boolean,
): Promise<IBlockAppResponse> => {
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const validated = AppValidator.ensureBlockAppPayload({ packageName: rawPackageName, isBlocked });

  const app = await AppRepository.setAppBlockStatus(childId, validated.packageName, validated.isBlocked);

  const eventName = validated.isBlocked ? SOCKET_EVENTS.APP_BLOCKED : SOCKET_EVENTS.APP_UNBLOCKED;
  const pushType = validated.isBlocked ? "BLOCK_APP" : "UNBLOCK_APP";
  const timestamp = new Date().toISOString();

  const commandPayload = {
    packageName: validated.packageName,
    appName: app.appName,
    isBlocked: validated.isBlocked,
    timestamp,
  };

  // 1. Instant Socket delivery (if child device socket is connected)
  emitToDevice(childId, eventName, commandPayload);

  // 2. High-priority FCM silent data push (wakes device from Doze mode if screen off, queues in FCM if phone off)
  await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);

  // 3. Notify parent socket room
  emitToUser(parentId, eventName, {
    childId,
    childName: child.name,
    ...commandPayload,
  });

  return {
    childId,
    packageName: validated.packageName,
    appName: app.appName,
    isBlocked: validated.isBlocked,
    blockedAt: app.blockedAt,
    message: `App ${app.appName || validated.packageName} was ${validated.isBlocked ? "blocked" : "unblocked"} successfully.`,
  };
};

export const AppService = {
  syncInstalledApps,
  getInstalledApps,
  getChildInstalledApps,
  recordAppInstalled,
  recordAppUninstalled,
  uploadAppIcon,
  blockApp,
};

export default AppService;

