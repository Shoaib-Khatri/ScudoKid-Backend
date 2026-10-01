import { InstalledApp, InstalledAppInstance } from "../../models/InstalledApp";
import { IInstalledAppPayload } from "../../interfaces/app.interface";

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

/**
 * Reconciles the child's full installed-apps list against what's stored:
 * incoming packages are inserted or updated (reviving any that were
 * previously marked uninstalled), and active packages missing from the
 * incoming list are marked uninstalled. Returns counts for the sync summary.
 */
export const syncInstalledApps = async (
  childId: string,
  apps: IInstalledAppPayload[],
): Promise<{ added: number; updated: number; removed: number }> => {
  const existing = (await InstalledApp.findAll({ where: { childId } })) as InstalledAppInstance[];
  const existingByPackage = new Map(existing.map((app) => [app.packageName, app]));

  let added = 0;
  let updated = 0;

  for (const app of apps) {
    const current = existingByPackage.get(app.packageName);
    existingByPackage.delete(app.packageName);

    if (current) {
      await current.update({
        appName: app.appName,
        versionName: app.versionName ?? current.versionName,
        versionCode: app.versionCode ?? current.versionCode,
        icon: app.icon ?? current.icon,
        category: app.category ?? current.category,
        isSystemApp: app.isSystemApp ?? current.isSystemApp,
        installedAt: app.installedAt ?? current.installedAt,
        uninstalledAt: null,
        lastSeenAt: new Date(),
      });
      updated += 1;
    } else {
      await InstalledApp.create({
        childId,
        packageName: app.packageName,
        appName: app.appName,
        versionName: app.versionName ?? null,
        versionCode: app.versionCode ?? null,
        icon: app.icon ?? null,
        category: app.category ?? null,
        isSystemApp: app.isSystemApp ?? false,
        installedAt: app.installedAt ?? null,
        lastSeenAt: new Date(),
      });
      added += 1;
    }
  }

  // Anything left in the map was active before but missing from this sync -> uninstalled
  const toRemove = [...existingByPackage.values()].filter((app) => !app.uninstalledAt);
  const removed = toRemove.length;
  if (removed > 0) {
    await InstalledApp.update(
      { uninstalledAt: new Date() },
      { where: { id: toRemove.map((app) => app.id) } },
    );
  }

  return { added, updated, removed };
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

  if (existing) {
    await existing.update({
      appName: payload.appName,
      versionName: payload.versionName ?? existing.versionName,
      versionCode: payload.versionCode ?? existing.versionCode,
      icon: payload.icon ?? existing.icon,
      category: payload.category ?? existing.category,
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
    versionName: payload.versionName ?? null,
    versionCode: payload.versionCode ?? null,
    icon: payload.icon ?? null,
    category: payload.category ?? null,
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

export const AppRepository = {
  findActiveAppsByChild,
  findByChildAndPackage,
  syncInstalledApps,
  upsertSingleApp,
  markAppUninstalled,
};

export default AppRepository;
