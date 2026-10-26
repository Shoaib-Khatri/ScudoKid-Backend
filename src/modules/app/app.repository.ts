import { InstalledApp, InstalledAppInstance } from "../../models/InstalledApp";
import {
  IInstalledAppPayload,
  IInstalledAppAttributes,
  IInstalledAppCreationAttributes,
} from "../../interfaces/app.interface";
import { hasAppIcon, getAppIconUrl } from "../../helpers/iconStorage";

/**
 * Finds all currently-installed (not soft-deleted) apps for a child.
 */
export const findActiveAppsByChild = async (childId: string): Promise<InstalledAppInstance[]> => {
  return (await InstalledApp.findAll({
    where: { childId, uninstalledAt: null },
    order: [["appName", "ASC"]],
  })) as InstalledAppInstance[];
};

/**
 * Finds a single app row for a child by package name, regardless of its
 * installed/uninstalled state.
 */
export const findByChildAndPackage = async (
  childId: string,
  packageName: string,
): Promise<InstalledAppInstance | null> => {
  return (await InstalledApp.findOne({
    where: { childId, packageName },
  })) as InstalledAppInstance | null;
};

const truncateString = (val?: string | null, max = 255): string | null => {
  if (val === undefined || val === null) return null;
  return val.length > max ? val.slice(0, max) : val;
};

/**
 * Reconciles the child's full installed-apps list against what's stored:
 * incoming packages are inserted or updated (reviving any that were
 * previously marked uninstalled), and active packages missing from the
 * incoming list are marked uninstalled. Returns counts for the sync summary.
 *
 * Uses batch operations (bulkCreate for new apps, single IN-clause update for
 * unchanged lastSeenAt apps, and concurrent chunks for modified apps) to ensure
 * fast completion even with hundreds of apps.
 */
export const syncInstalledApps = async (
  childId: string,
  apps: IInstalledAppPayload[],
): Promise<{ added: number; updated: number; removed: number; missingIcons: string[] }> => {
  const existing = (await InstalledApp.findAll({ where: { childId } })) as InstalledAppInstance[];
  const existingByPackage = new Map(existing.map((app) => [app.packageName, app]));

  let added = 0;
  let updated = 0;
  const missingIconsSet = new Set<string>();

  const toCreate: IInstalledAppCreationAttributes[] = [];
  const toTouchIds: string[] = [];
  const toFullUpdate: Array<{
    instance: InstalledAppInstance;
    values: Partial<IInstalledAppAttributes>;
  }> = [];

  const now = new Date();

  for (const app of apps) {
    const current = existingByPackage.get(app.packageName);
    existingByPackage.delete(app.packageName);

    const versionName = truncateString(app.versionName ?? current?.versionName, 255);
    const category = truncateString(app.category ?? current?.category, 100);

    // Resolve icon: incoming processed icon, or existing DB icon, or check disk
    let resolvedIcon = app.icon ?? current?.icon ?? null;
    if (!resolvedIcon && hasAppIcon(app.packageName)) {
      resolvedIcon = getAppIconUrl(app.packageName);
    }

    const isSystem = app.isSystemApp ?? current?.isSystemApp ?? false;

    // If still no icon found anywhere, mark package as needing an icon upload (excluding background OS system apps)
    if (!resolvedIcon && !isSystem) {
      missingIconsSet.add(app.packageName);
    }

    if (current) {
      // Check if any attributes changed besides lastSeenAt
      const hasChanged =
        current.appName !== app.appName ||
        current.versionName !== versionName ||
        current.versionCode !== (app.versionCode ?? current.versionCode) ||
        current.icon !== resolvedIcon ||
        current.category !== category ||
        current.isSystemApp !== isSystem ||
        current.uninstalledAt !== null;

      if (hasChanged) {
        toFullUpdate.push({
          instance: current,
          values: {
            appName: app.appName,
            versionName,
            versionCode: app.versionCode ?? current.versionCode,
            icon: resolvedIcon,
            category,
            isSystemApp: isSystem,
            installedAt: (app.installedAt ?? current.installedAt) as any,
            uninstalledAt: null,
            lastSeenAt: now,
          },
        });
      } else {
        toTouchIds.push(current.id);
      }
      updated += 1;
    } else {
      toCreate.push({
        childId,
        packageName: app.packageName,
        appName: app.appName,
        versionName,
        versionCode: app.versionCode ?? null,
        icon: resolvedIcon,
        category,
        isSystemApp: isSystem,
        installedAt: (app.installedAt ?? null) as any,
        lastSeenAt: now,
      });
      added += 1;
    }
  }

  // 1. Bulk insert all new apps in a single batch query
  if (toCreate.length > 0) {
    await InstalledApp.bulkCreate(toCreate as any);
  }

  // 2. Batch update lastSeenAt for all unchanged apps in a single query
  if (toTouchIds.length > 0) {
    await InstalledApp.update(
      { lastSeenAt: now },
      { where: { id: toTouchIds } },
    );
  }

  // 3. Concurrently update apps that have actual changes (revived, updated version, etc.)
  if (toFullUpdate.length > 0) {
    const CHUNK_SIZE = 10;
    for (let i = 0; i < toFullUpdate.length; i += CHUNK_SIZE) {
      const chunk = toFullUpdate.slice(i, i + CHUNK_SIZE);
      await Promise.all(chunk.map(({ instance, values }) => instance.update(values)));
    }
  }

  // 4. Anything left in the map was active before but missing from this sync -> uninstalled
  const toRemove = [...existingByPackage.values()].filter((app) => !app.uninstalledAt);
  const removed = toRemove.length;
  if (removed > 0) {
    await InstalledApp.update(
      { uninstalledAt: now },
      { where: { id: toRemove.map((app) => app.id) } },
    );
  }

  return { added, updated, removed, missingIcons: Array.from(missingIconsSet) };
};

/**
 * Upserts a single app row for a live "app installed" event — inserts if new,
 * or revives/refreshes it if it already exists (including a previously
 * uninstalled row for the same package being reinstalled).
 */
export const upsertSingleApp = async (
  childId: string,
  payload: IInstalledAppPayload,
): Promise<InstalledAppInstance> => {
  const existing = await findByChildAndPackage(childId, payload.packageName);

  const versionName = truncateString(payload.versionName ?? existing?.versionName, 255);
  const category = truncateString(payload.category ?? existing?.category, 100);

  if (existing) {
    await existing.update({
      appName: payload.appName,
      versionName,
      versionCode: payload.versionCode ?? existing.versionCode,
      icon: payload.icon ?? existing.icon,
      category,
      isSystemApp: payload.isSystemApp ?? existing.isSystemApp,
      installedAt: payload.installedAt ?? new Date(),
      uninstalledAt: null,
      lastSeenAt: new Date(),
    });
    return existing;
  }

  return (await InstalledApp.create({
    childId,
    packageName: payload.packageName,
    appName: payload.appName,
    versionName,
    versionCode: payload.versionCode ?? null,
    icon: payload.icon ?? null,
    category,
    isSystemApp: payload.isSystemApp ?? false,
    installedAt: payload.installedAt ?? new Date(),
    lastSeenAt: new Date(),
  })) as InstalledAppInstance;
};

/**
 * Marks a single app uninstalled for a live "app uninstalled" event.
 * No-op (returns null) if the package was never recorded for this child.
 */
export const markAppUninstalled = async (
  childId: string,
  packageName: string,
): Promise<InstalledAppInstance | null> => {
  const existing = await findByChildAndPackage(childId, packageName);
  if (!existing) return null;

  await existing.update({ uninstalledAt: new Date() });
  return existing;
};

/**
 * Updates the icon URL for all installed app records matching the given package name.
 */
export const updateAppIconByPackage = async (
  packageName: string,
  iconUrl: string,
): Promise<number> => {
  const [affected] = await InstalledApp.update(
    { icon: iconUrl },
    { where: { packageName } },
  );
  return affected;
};

/**
 * Updates or persists the block status of an app package for a child.
 * If the app record exists, updates `isBlocked` and `blockedAt`.
 * If it doesn't exist yet (e.g. pre-emptive block by parent before child installs it),
 * creates a new record.
 */
export const setAppBlockStatus = async (
  childId: string,
  packageName: string,
  isBlocked: boolean,
): Promise<InstalledAppInstance> => {
  const existing = await findByChildAndPackage(childId, packageName);
  const now = new Date();

  if (existing) {
    await existing.update({
      isBlocked,
      blockedAt: isBlocked ? now : null,
    });
    return existing;
  }

  return (await InstalledApp.create({
    childId,
    packageName,
    appName: packageName,
    isSystemApp: false,
    isBlocked,
    blockedAt: isBlocked ? now : null,
    lastSeenAt: now,
  })) as InstalledAppInstance;
};

/**
 * Finds all package names currently marked as blocked for a child.
 */
export const findBlockedPackageNamesByChild = async (
  childId: string,
): Promise<string[]> => {
  const blockedApps = (await InstalledApp.findAll({
    where: {
      childId,
      isBlocked: true,
      uninstalledAt: null,
    },
    attributes: ["packageName"],
  })) as InstalledAppInstance[];

  return blockedApps.map((app) => app.packageName);
};

export const AppRepository = {
  findActiveAppsByChild,
  findByChildAndPackage,
  syncInstalledApps,
  upsertSingleApp,
  markAppUninstalled,
  updateAppIconByPackage,
  setAppBlockStatus,
  findBlockedPackageNamesByChild,
};

export default AppRepository;

