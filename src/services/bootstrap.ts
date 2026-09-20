import { Server as HttpServer } from "node:http";
import { connectDatabase, syncDatabase } from "../config/database";
import { connectRedis } from "../config/redis";
import { initSocket } from "../socket";
import { seedRoles } from "../seed";

/**
 * Connects to Postgres and Redis concurrently, initializes Socket.IO,
 * then starts the shared HTTP server.
 */
export const bootstrap = async (
  httpServer: HttpServer,
  port: number,
): Promise<void> => {
  try {
    await Promise.all([connectDatabase(), connectRedis()]);
    await syncDatabase();
    await seedRoles();

    initSocket(httpServer);
    console.log("⚡ [Socket] Initialized.");

    httpServer.listen(port, () => {
      console.log(`🚀 ScudoKid Backend server listening on port ${port}`);
      console.log(`   Local URL: http://localhost:${port}`);
      console.log(`   Environment: ${process.env.NODE_ENV || "development"}`);
    });
  } catch (error) {
    console.error("❌ Server failed to start:", error);

    if (process.env.NODE_ENV === "production") {
      process.exit(1);
    }

    try {
      initSocket(httpServer);
    } catch {}

    httpServer.listen(port, () => {
      console.log(
        `🚀 ScudoKid Backend server listening on port ${port} (degraded — DB/Redis disconnected)`,
      );
    });
  }
};

export default bootstrap;
