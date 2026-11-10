import { Sequelize } from "sequelize";
import { isDev } from "./env";
import { ensureSchemaIntegrity } from "./migrate";
import { logger } from "./logger";

const dbUrl = new URL(process.env.DATABASE_URL || "postgres://postgres:postgres@localhost:5432/scudokid");
dbUrl.search = "";

const isLocalhost = dbUrl.hostname === "localhost" || dbUrl.hostname === "127.0.0.1";
const enableSsl = process.env.DB_SSL !== undefined ? process.env.DB_SSL === "true" : !isLocalhost;

export const sequelize = new Sequelize(dbUrl.toString(), {
  dialect: "postgres",
  logging: isDev ? (msg: string) => logger.debug(msg) : false,
  dialectOptions: enableSsl
    ? {
        ssl: {
          require: true,
          rejectUnauthorized: false,
        },
      }
    : {},
  pool: {
    max: Number(process.env.DB_POOL_MAX) || 10,
    min: Number(process.env.DB_POOL_MIN) || 0,
    acquire: 30000,
    idle: 10000,
  },
  retry: {
    max: 3,
  },
});

sequelize.addHook("afterDefine", (model: any) => {
  model.prototype.toJSON = function (this: { get: () => Record<string, unknown> }) {
    const values = { ...this.get() };
    delete values.password;
    return values;
  };
});

export const connectDatabase = async (retries = 5, delayMs = 3000): Promise<void> => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sequelize.authenticate();
      logger.info("PostgreSQL connected successfully");
      return;
    } catch (error: any) {
      logger.error({ err: error, attempt, retries }, "Database connection failed");
      if (attempt === retries) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
};

export const syncDatabase = async (): Promise<void> => {
  if (isDev) {
    try {
      await sequelize.sync({ alter: true });
      logger.info("Database synced (models synchronized)");
    } catch (error: any) {
      if (error?.original?.code === "42601" || error?.name === "SequelizeDatabaseError") {
        await sequelize.sync();
        logger.info("Database synced (standard sync fallback)");
      } else {
        throw error;
      }
    }
  }

  // Idempotently apply missing columns to existing tables where alter: true was skipped or failed
  await ensureSchemaIntegrity();
};

export default sequelize;
