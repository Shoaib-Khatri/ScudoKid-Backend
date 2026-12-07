import sequelize from "./database";
import { logger } from "./logger";

export const ensureSchemaIntegrity = async (): Promise<void> => {
  const alterQueries = [
    // children table
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "isOnline" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "isDeviceLocked" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "deviceLockedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "deviceLockReason" VARCHAR(255);`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "isLinked" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "pairingCode" VARCHAR(16);`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "pairingCodeExpiresAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "linkedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "children" ADD COLUMN IF NOT EXISTS "deviceInfo" JSONB;`,

    // device_profiles table
    `ALTER TABLE "device_profiles" ADD COLUMN IF NOT EXISTS "isOnline" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "device_profiles" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "device_profiles" ADD COLUMN IF NOT EXISTS "lastCapturedAt" TIMESTAMP WITH TIME ZONE;`,

    // users table
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "relationship" VARCHAR(50);`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "country" VARCHAR(100);`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "city" VARCHAR(100);`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "phoneNo" VARCHAR(30);`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "image" VARCHAR(255);`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "isOnboarded" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "onboardingStep" INTEGER NOT NULL DEFAULT 1;`,

    // installed_apps table
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "icon" VARCHAR(255);`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "iconPath" VARCHAR(255);`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "isBlocked" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "isCurrentlyOpen" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "lastUsedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "dailyUsageSeconds" INTEGER NOT NULL DEFAULT 0;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP WITH TIME ZONE DEFAULT NOW();`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "blockedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "uninstalledAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "category" VARCHAR(100);`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "appType" VARCHAR(50);`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "riskScore" INTEGER NOT NULL DEFAULT 0;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "riskReasons" JSONB;`,
    `ALTER TABLE "installed_apps" ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP WITH TIME ZONE;`,

    // app_daily_usages table
    `ALTER TABLE "app_daily_usages" ADD COLUMN IF NOT EXISTS "isCurrentlyOpen" BOOLEAN NOT NULL DEFAULT false;`,
    `ALTER TABLE "app_daily_usages" ADD COLUMN IF NOT EXISTS "lastOpenedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "app_daily_usages" ADD COLUMN IF NOT EXISTS "lastClosedAt" TIMESTAMP WITH TIME ZONE;`,
    `ALTER TABLE "app_daily_usages" ADD COLUMN IF NOT EXISTS "usageSeconds" INTEGER NOT NULL DEFAULT 0;`,
    `ALTER TABLE "app_daily_usages" ADD COLUMN IF NOT EXISTS "launchCount" INTEGER NOT NULL DEFAULT 0;`,
  ];

  let appliedCount = 0;
  for (const sql of alterQueries) {
    try {
      await sequelize.query(sql);
      appliedCount++;
    } catch (err: any) {
      logger.debug({ sql, err: err?.message }, "Column check skipped");
    }
  }

  logger.info({ appliedCount, total: alterQueries.length }, "Database schema integrity verified");
};

