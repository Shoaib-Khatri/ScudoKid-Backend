import { Sequelize } from "sequelize";

export const isDev = process.env.NODE_ENV !== "production";

const dbUrl = new URL(process.env.DATABASE_URL ?? "");
dbUrl.search = "";

export const sequelize = new Sequelize(dbUrl.toString(), {
  dialect: "postgres",
  logging: isDev ? (msg: string) => console.log(msg) : false,
  dialectOptions: {
    ssl: {
      require: true,
      rejectUnauthorized: false,
    },
  },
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
  model.prototype.toJSON = function (this: {
    get: () => Record<string, unknown>;
  }) {
    const values = { ...this.get() };
    delete values.password;
    return values;
  };
});

export const connectDatabase = async (
  retries = 5,
  delayMs = 3000,
): Promise<void> => {
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await sequelize.authenticate();
      console.log("✅ PostgreSQL connected successfully");
      return;
    } catch (error: any) {
      console.error(
        `❌ Database connection failed (attempt ${attempt}/${retries}): ${error.message}`,
      );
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
      console.log("✅ Database synced (models synchronized)");
    } catch (error: any) {
      if (
        error?.original?.code === "42601" ||
        error?.name === "SequelizeDatabaseError"
      ) {
        await sequelize.sync();
        console.log("✅ Database synced (standard sync fallback)");
      } else {
        throw error;
      }
    }
  }
};

export default sequelize;
