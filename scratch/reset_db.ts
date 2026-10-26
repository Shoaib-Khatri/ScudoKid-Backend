import "dotenv/config";
import { sequelize, connectDatabase } from "../src/config/database";
import { seedRoles } from "../src/seed";
import { logger } from "../src/config/logger";

/**
 * Script to wipe all application data from the database.
 * Preserves or re-seeds default roles so the app remains fully functional.
 */
async function resetDatabase() {
  try {
    logger.info("Connecting to database...");
    await connectDatabase();

    logger.warn("⚠️ Wiping all data from database tables...");

    // Truncate all child and user tables with CASCADE
    await sequelize.query(`
      TRUNCATE TABLE 
        user_sessions, 
        installed_apps, 
        device_profiles, 
        children, 
        users 
      RESTART IDENTITY CASCADE;
    `);

    // Ensure roles (parent, child, admin) are present
    await seedRoles();

    logger.info("✅ All user, child, device, and session data deleted successfully!");
    logger.info("Default roles (parent, child, admin) preserved.");
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, "❌ Failed to reset database");
    process.exit(1);
  }
}

resetDatabase();
