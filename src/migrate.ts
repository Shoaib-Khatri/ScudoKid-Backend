import "dotenv/config";
import { connectDatabase } from "./config/database";
import { ensureSchemaIntegrity } from "./config/migrate";
import { logger } from "./config/logger";

export const runMigrations = async (): Promise<void> => {
  try {
    await connectDatabase();
    await ensureSchemaIntegrity();
    logger.info("Schema migrations executed successfully");
    process.exit(0);
  } catch (error) {
    logger.error({ err: error }, "Migration execution failed");
    process.exit(1);
  }
};

if (require.main === module) {
  runMigrations();
}

