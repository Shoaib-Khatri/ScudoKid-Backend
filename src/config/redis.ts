import { createClient } from "redis";
import { logger } from "./logger";

const MAX_RECONNECT_ATTEMPTS = 5;

export const redisClient = createClient({
  url: process.env.REDIS_URL,
  socket: {
    connectTimeout: 10000,
    reconnectStrategy: (retries) => {
      if (retries > MAX_RECONNECT_ATTEMPTS) {
        return new Error("Redis: max reconnect attempts reached");
      }
      return Math.min(retries * 200, 2000);
    },
  },
});

redisClient.on("error", (error: Error) => {
  logger.error({ err: error }, "Redis client error");
});

/**
 * Connects to Redis. Bounded by connectTimeout + reconnectStrategy above so a
 * genuinely unreachable host rejects instead of hanging server startup forever.
 */
export const connectRedis = async (): Promise<void> => {
  await redisClient.connect();
  logger.info("Redis connected successfully");
};

export default redisClient;
