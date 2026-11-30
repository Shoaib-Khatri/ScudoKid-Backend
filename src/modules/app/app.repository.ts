import { Op } from "sequelize";
import { InstalledApp, InstalledAppInstance } from "../../models/InstalledApp";
import { AppDailyUsage, AppDailyUsageInstance } from "../../models/AppDailyUsage";
import { Child } from "../../models/Child";
import {
  IInstalledAppPayload,
  IInstalledAppAttributes,
  IInstalledAppCreationAttributes,
  ISingleAppUsageRecord,
  IAppUsageItem,
  IChildAppUsageResponse,
  IAppUsageHistoryResponse,
} from "../../interfaces/app.interface";
import { hasAppIcon, getAppIconUrl } from "../../helpers/iconStorage";

export const getTodayDateString = (): string => new Date().toISOString().slice(0, 10);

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

/**
 * Updates the currently opened (foreground) app for a child.
 * If packageName is provided and isClosed is not true:
 *   - Closes previously open apps in both InstalledApp and AppDailyUsage.
 *   - Marks the target app as isCurrentlyOpen = true.
 *   - Upserts today's AppDailyUsage record with incremented launchCount and lastOpenedAt.
 *   - Updates Child.deviceInfo.currentApp.
 * If packageName is null/empty or isClosed is true:
 *   - Marks currently open apps as isCurrentlyOpen = false.
 *   - Clears Child.deviceInfo.currentApp.
 */
export const setForegroundApp = async (
  childId: string,
  packageName: string | null | undefined,
  appName?: string,
  category?: string,
  openedAt?: Date | string | null,
  isClosed?: boolean,
): Promise<IAppUsageItem | null> => {
  const now = openedAt ? new Date(openedAt) : new Date();
  const today = getTodayDateString();

  // If app is closed, device locked, or returned to launcher home
  if (isClosed || !packageName || !packageName.trim()) {
    await Promise.all([
      InstalledApp.update(
        { isCurrentlyOpen: false },
        { where: { childId, isCurrentlyOpen: true } },
      ),
      AppDailyUsage.update(
        { isCurrentlyOpen: false, lastClosedAt: now },
        { where: { childId, isCurrentlyOpen: true } },
      ),
    ]);

    const child = await Child.findByPk(childId);
    if (child) {
      const existingInfo = (child.deviceInfo as Record<string, any>) || {};
      await child.update({
        deviceInfo: { ...existingInfo, currentApp: null },
        lastSeenAt: now,
      });
    }

    return null;
  }

  const pkg = packageName.trim();

  // 1. Close any previously open apps for this child
  await Promise.all([
    InstalledApp.update(
      { isCurrentlyOpen: false },
      { where: { childId, isCurrentlyOpen: true } },
    ),
    AppDailyUsage.update(
      { isCurrentlyOpen: false, lastClosedAt: now },
      { where: { childId, isCurrentlyOpen: true } },
    ),
  ]);

  // 2. Find or create the InstalledApp record
  let installedApp = await InstalledApp.findOne({
    where: { childId, packageName: pkg },
  });

  let resolvedIcon = installedApp?.icon || null;
  if (!resolvedIcon && hasAppIcon(pkg)) {
    resolvedIcon = getAppIconUrl(pkg);
  }

  if (installedApp) {
    await installedApp.update({
      isCurrentlyOpen: true,
      lastUsedAt: now,
      lastSeenAt: now,
      appName: appName || installedApp.appName,
      category: category || installedApp.category,
      icon: resolvedIcon,
      uninstalledAt: null,
    });
  } else {
    installedApp = (await InstalledApp.create({
      childId,
      packageName: pkg,
      appName: appName || pkg,
      category: category || null,
      icon: resolvedIcon,
      isCurrentlyOpen: true,
      lastUsedAt: now,
      lastSeenAt: now,
    })) as InstalledAppInstance;
  }

  // 3. Upsert today's AppDailyUsage record
  let dailyUsage = await AppDailyUsage.findOne({
    where: { childId, date: today, packageName: pkg },
  });

  if (dailyUsage) {
    await dailyUsage.update({
      isCurrentlyOpen: true,
      lastOpenedAt: now,
      launchCount: dailyUsage.launchCount + 1,
      appName: appName || dailyUsage.appName,
    });
  } else {
    dailyUsage = (await AppDailyUsage.create({
      childId,
      packageName: pkg,
      appName: appName || installedApp.appName || pkg,
      date: today,
      usageSeconds: 0,
      launchCount: 1,
      isCurrentlyOpen: true,
      lastOpenedAt: now,
    })) as AppDailyUsageInstance;
  }

  // 4. Update child deviceInfo.currentApp
  const child = await Child.findByPk(childId);
  if (child) {
    const existingInfo = (child.deviceInfo as Record<string, any>) || {};
    await child.update({
      deviceInfo: {
        ...existingInfo,
        currentApp: {
          packageName: pkg,
          appName: installedApp.appName,
          category: installedApp.category,
          icon: resolvedIcon,
          openedAt: now.toISOString(),
        },
      },
      lastSeenAt: now,
    });
  }

  return {
    packageName: pkg,
    appName: installedApp.appName,
    icon: resolvedIcon,
    category: installedApp.category,
    isBlocked: installedApp.isBlocked,
    usageSeconds: dailyUsage.usageSeconds,
    usageMinutes: Math.round(dailyUsage.usageSeconds / 60),
    launchCount: dailyUsage.launchCount,
    isCurrentlyOpen: true,
    lastOpenedAt: now,
    percentage: 0,
  };
};

/**
 * Persists cumulative app usage stats reported by child device. Each app item
 * may carry its own `date` (allowing a single request to backfill several
 * days of history for one or more apps); items without their own date fall
 * back to the request-level `date`, or today.
 */
export const recordAppUsage = async (
  childId: string,
  date: string | undefined,
  apps: ISingleAppUsageRecord[],
): Promise<IChildAppUsageResponse> => {
  const today = getTodayDateString();
  const defaultDate = date || today;
  const now = new Date();

  // 1. Process and upsert each app's usage against its own resolved date
  for (const item of apps) {
    if (!item.packageName || typeof item.usageSeconds !== "number") continue;
    const pkg = item.packageName.trim();
    const itemDate = item.date || defaultDate;
    const usageSec = Math.max(0, Math.floor(item.usageSeconds));
    const launchCount = typeof item.launchCount === "number" ? Math.max(0, item.launchCount) : undefined;

    const existingUsage = await AppDailyUsage.findOne({
      where: { childId, date: itemDate, packageName: pkg },
    });

    if (existingUsage) {
      await existingUsage.update({
        usageSeconds: Math.max(existingUsage.usageSeconds, usageSec),
        launchCount:
          launchCount !== undefined
            ? Math.max(existingUsage.launchCount, launchCount)
            : existingUsage.launchCount,
        appName: item.appName || existingUsage.appName,
      });
    } else {
      await AppDailyUsage.create({
        childId,
        packageName: pkg,
        appName: item.appName || pkg,
        date: itemDate,
        usageSeconds: usageSec,
        launchCount: launchCount ?? 1,
        isCurrentlyOpen: false,
      });
    }

    // Also update InstalledApp's rolling counter when reporting today's usage
    if (itemDate === today) {
      await InstalledApp.update(
        {
          dailyUsageSeconds: usageSec,
          lastUsedAt: now,
        },
        { where: { childId, packageName: pkg } },
      );
    }
  }

  // 2. Return the consolidated daily app usage for the request's primary date
  return getDailyAppUsage(childId, defaultDate);
};

/**
 * Retrieves day-by-day usage history for a single app over the last `days`
 * days (inclusive of today), for the parent-facing per-app history view.
 */
export const getAppUsageHistoryForPackage = async (
  childId: string,
  packageName: string,
  days: number,
): Promise<IAppUsageHistoryResponse> => {
  const end = new Date();
  const start = new Date();
  start.setDate(end.getDate() - (days - 1));

  const startDate = start.toISOString().slice(0, 10);
  const endDate = end.toISOString().slice(0, 10);

  const records = await AppDailyUsage.findAll({
    where: {
      childId,
      packageName,
      date: { [Op.between]: [startDate, endDate] },
    },
    order: [["date", "ASC"]],
  });

  const byDate = new Map(records.map((r) => [r.date, r]));

  const history = [];
  let totalUsageSeconds = 0;
  for (let i = 0; i < days; i += 1) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    const record = byDate.get(dateStr);
    const usageSeconds = record?.usageSeconds ?? 0;
    totalUsageSeconds += usageSeconds;
    history.push({
      date: dateStr,
      usageSeconds,
      usageMinutes: Math.round(usageSeconds / 60),
      launchCount: record?.launchCount ?? 0,
    });
  }

  const appName = records.find((r) => r.appName)?.appName || packageName;

  return {
    childId,
    packageName,
    appName,
    days,
    startDate,
    endDate,
    totalUsageSeconds,
    totalUsageMinutes: Math.round(totalUsageSeconds / 60),
    history,
    message:
      totalUsageSeconds > 0
        ? "App usage history retrieved successfully."
        : "No app usage recorded for this app in the selected period.",
  };
};

/**
 * Retrieves the daily app usage breakdown for a child on a given date.
 */
export const getDailyAppUsage = async (
  childId: string,
  date?: string,
): Promise<IChildAppUsageResponse> => {
  const targetDate = date || getTodayDateString();

  const [usageRecords, installedApps] = await Promise.all([
    AppDailyUsage.findAll({
      where: { childId, date: targetDate },
      order: [["usageSeconds", "DESC"]],
    }),
    InstalledApp.findAll({
      where: { childId },
    }),
  ]);

  const installedByPkg = new Map(installedApps.map((app) => [app.packageName, app]));

  let totalUsageSeconds = 0;
  for (const u of usageRecords) {
    totalUsageSeconds += u.usageSeconds;
  }
  const totalUsageMinutes = Math.round(totalUsageSeconds / 60);

  let currentlyOpenApp: IAppUsageItem | null = null;

  const apps: IAppUsageItem[] = usageRecords.map((record) => {
    const installed = installedByPkg.get(record.packageName);
    let icon = installed?.icon || null;
    if (!icon && hasAppIcon(record.packageName)) {
      icon = getAppIconUrl(record.packageName);
    }

    const percentage =
      totalUsageSeconds > 0
        ? Number(((record.usageSeconds / totalUsageSeconds) * 100).toFixed(1))
        : 0;

    const item: IAppUsageItem = {
      packageName: record.packageName,
      appName: record.appName || installed?.appName || record.packageName,
      icon,
      category: installed?.category || null,
      isBlocked: installed?.isBlocked ?? false,
      usageSeconds: record.usageSeconds,
      usageMinutes: Math.round(record.usageSeconds / 60),
      launchCount: record.launchCount,
      isCurrentlyOpen: record.isCurrentlyOpen,
      lastOpenedAt: record.lastOpenedAt,
      percentage,
    };

    if (record.isCurrentlyOpen) {
      currentlyOpenApp = item;
    }

    return item;
  });

  // If no record has isCurrentlyOpen = true in AppDailyUsage, check InstalledApp
  if (!currentlyOpenApp) {
    const openInstalled = installedApps.find((app) => app.isCurrentlyOpen && !app.uninstalledAt);
    if (openInstalled) {
      let icon = openInstalled.icon || null;
      if (!icon && hasAppIcon(openInstalled.packageName)) {
        icon = getAppIconUrl(openInstalled.packageName);
      }
      currentlyOpenApp = {
        packageName: openInstalled.packageName,
        appName: openInstalled.appName,
        icon,
        category: openInstalled.category,
        isBlocked: openInstalled.isBlocked,
        usageSeconds: openInstalled.dailyUsageSeconds ?? 0,
        usageMinutes: Math.round((openInstalled.dailyUsageSeconds ?? 0) / 60),
        launchCount: 1,
        isCurrentlyOpen: true,
        lastOpenedAt: openInstalled.lastUsedAt,
        percentage: 0,
      };
    }
  }

  return {
    childId,
    date: targetDate,
    totalUsageSeconds,
    totalUsageMinutes,
    currentlyOpenApp,
    apps,
    message: apps.length > 0 ? "App usage retrieved successfully." : "No app usage recorded for this date.",
  };
};

/**
 * Retrieves the currently foreground app for a child device.
 */
export const getCurrentlyOpenApp = async (
  childId: string,
): Promise<IAppUsageItem | null> => {
  const today = getTodayDateString();

  // 1. Look for currently open in AppDailyUsage
  const activeDaily = await AppDailyUsage.findOne({
    where: { childId, date: today, isCurrentlyOpen: true },
  });

  if (activeDaily) {
    const installed = await InstalledApp.findOne({
      where: { childId, packageName: activeDaily.packageName },
    });
    let icon = installed?.icon || null;
    if (!icon && hasAppIcon(activeDaily.packageName)) {
      icon = getAppIconUrl(activeDaily.packageName);
    }

    return {
      packageName: activeDaily.packageName,
      appName: activeDaily.appName || installed?.appName || activeDaily.packageName,
      icon,
      category: installed?.category || null,
      isBlocked: installed?.isBlocked ?? false,
      usageSeconds: activeDaily.usageSeconds,
      usageMinutes: Math.round(activeDaily.usageSeconds / 60),
      launchCount: activeDaily.launchCount,
      isCurrentlyOpen: true,
      lastOpenedAt: activeDaily.lastOpenedAt,
      percentage: 0,
    };
  }

  // 2. Check InstalledApp
  const openInstalled = await InstalledApp.findOne({
    where: { childId, isCurrentlyOpen: true, uninstalledAt: null },
  });

  if (openInstalled) {
    let icon = openInstalled.icon || null;
    if (!icon && hasAppIcon(openInstalled.packageName)) {
      icon = getAppIconUrl(openInstalled.packageName);
    }

    return {
      packageName: openInstalled.packageName,
      appName: openInstalled.appName,
      icon,
      category: openInstalled.category,
      isBlocked: openInstalled.isBlocked,
      usageSeconds: openInstalled.dailyUsageSeconds ?? 0,
      usageMinutes: Math.round((openInstalled.dailyUsageSeconds ?? 0) / 60),
      launchCount: 1,
      isCurrentlyOpen: true,
      lastOpenedAt: openInstalled.lastUsedAt,
      percentage: 0,
    };
  }

  return null;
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
  setForegroundApp,
  recordAppUsage,
  getDailyAppUsage,
  getAppUsageHistoryForPackage,
  getCurrentlyOpenApp,
};

export default AppRepository;
