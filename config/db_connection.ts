import Joi from 'joi';
import { Sequelize } from 'sequelize';
import dotenv from 'dotenv';

dotenv.config();

/**
 * Joi schema validates server + DB env config before use,
 * so misconfiguration fails fast with a readable message instead of a cryptic error.
 */
const envSchema = Joi.object({
    NODE_ENV: Joi.string().valid('development', 'production', 'test').default('development'),
    PORT: Joi.number().port().default(5000),
    ALLOWED_ORIGINS: Joi.string().allow('').default('*'),
    DB_HOST: Joi.string().hostname().default('localhost'),
    DB_PORT: Joi.number().port().default(5432),
    DB_NAME: Joi.string().required(),
    DB_USER: Joi.string().required(),
    DB_PASSWORD: Joi.string().allow('').default(''),
    DB_POOL_MAX: Joi.number().integer().min(1).max(100).default(10),
    DB_POOL_MIN: Joi.number().integer().min(0).max(50).default(0),
}).unknown(true);

const { value: config, error: validationError } = envSchema.validate(process.env, {
    abortEarly: false,
});

if (validationError) {
    const details = validationError.details.map((d) => `  - ${d.message}`).join('\n');
    throw new Error(`Config validation failed:\n${details}`);
}

/**
 * Fully validated environment config.
 */
export const envConfig: {
    NODE_ENV: string;
    PORT: number;
    ALLOWED_ORIGINS: string;
    DB_HOST: string;
    DB_PORT: number;
    DB_NAME: string;
    DB_USER: string;
    DB_PASSWORD: string;
    DB_POOL_MAX: number;
    DB_POOL_MIN: number;
} = config;

const isDev = envConfig.NODE_ENV !== 'production';

export const sequelize = new Sequelize(
    envConfig.DB_NAME,
    envConfig.DB_USER,
    envConfig.DB_PASSWORD,
    {
        host: envConfig.DB_HOST,
        port: envConfig.DB_PORT,
        dialect: 'postgres',
        logging: isDev ? (msg: string) => console.log(msg) : false,
        pool: {
            max: envConfig.DB_POOL_MAX,
            min: envConfig.DB_POOL_MIN,
            acquire: 30000,
            idle: 10000,
        },
        retry: {
            max: 3,
        },
    }
);

/**
 * Connects to PostgreSQL with retry and a readable error for the nodemon console.
 */
export const connectDatabase = async (retries = 5, delayMs = 3000): Promise<void> => {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            await sequelize.authenticate();
            console.log('✅ PostgreSQL connected successfully');
            return;
        } catch (error: any) {
            console.error(`❌ Database connection failed (attempt ${attempt}/${retries}): ${error.message}`);
            if (attempt === retries) {
                throw error;
            }
            await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
    }
};

/**
 * Syncs registered models (dev: alter, prod: none by default).
 */
export const syncDatabase = async (): Promise<void> => {
    if (isDev) {
        await sequelize.sync({ alter: true });
        console.log('✅ Database synced (models synchronized)');
    }
};

export default sequelize;