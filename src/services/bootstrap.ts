import { Server as HttpServer } from "node:http";
import { connectDatabase, syncDatabase } from "../config/database";
import { connectRedis } from "../config/redis";
import { logger } from "../config/logger";
import { isDev } from "../config/env";
import { initSocket } from "../socket";
import { seedRoles } from "../seed";
// import "../models";

const startServer = (httpServer: HttpServer, port: number, statusMessage: string): void => {
  httpServer.listen(port, () => {
    logger.info(
      { port, url: `http://localhost:${port}`, env: process.env.NODE_ENV || "development" },
      statusMessage,
    );
  });
};

/**
 * Connects to Postgres and Redis concurrently, initializes Socket.IO,
 * then starts the shared HTTP server.
 */
export const bootstrap = async (httpServer: HttpServer, port: number): Promise<void> => {
  try {
    await connectDatabase();
    await syncDatabase();
    await seedRoles();
  } catch (dbError) {
    logger.error({ err: dbError }, "Database initialization failed");
  }

  try {
    await connectRedis();
  } catch (redisError) {
    logger.warn({ err: redisError }, "Redis connection failed (continuing without Redis cache)");
  }

  try {
    initSocket(httpServer);
    logger.info("[Socket] Initialized");

    startServer(httpServer, port, "ScudoKid Backend server listening");
  } catch (error) {
    logger.error({ err: error }, "Server failed to start");

    if (!isDev) {
      process.exit(1);
    }

    try {
      initSocket(httpServer);
    } catch {}

    startServer(
      httpServer,
      port,
      "ScudoKid Backend server listening (degraded — DB/Redis disconnected)",
    );
  }
};

export default bootstrap;
