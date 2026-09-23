import "dotenv/config";
import { createServer } from "node:http";
import express, { Application, Request, Response } from "express";
import applySecurityMiddlewares from "./middleware/security";
import responseMiddleware from "./middleware/response.middleware";
import { serveUploads } from "./middleware/upload.middleware";
import { globalErrorHandler } from "./middleware/errorHandler.middleware";
import { notFoundHandler } from "./middleware/notFound.middleware";
import { asyncHandler } from "./helpers/asyncHandler";
import docsRouter from "./docs";
import appRoutes from "./routes";
import { bootstrap } from "./services/bootstrap";
import { httpLogger } from "./middleware/logger.middleware";

const app: Application = express();
const httpServer = createServer(app);
const PORT = Number(process.env.PORT) || 5000;

// 1. Pino HTTP Request Logger (assigns unique X-Request-ID and logs requests)
app.use(httpLogger);

// 2. Apply Security, CORS, Helmet, and Body Parser Middlewares
applySecurityMiddlewares(app);

// 2. Serve Static Upload Files Middleware
app.use("/uploads", serveUploads);

// 3. API Documentation (Scalar UI at /docs and raw spec at /openapi.json)
app.use(docsRouter);

// 4. Health Check Route
app.get(
  "/",
  asyncHandler(async (_req: Request, res: Response): Promise<void> => {
    res.locals.data = { server: "ScudoKid Backend API", version: "1.0.0" };
    res.locals.message = "success";
  }),
);

// 4. Central Route Middleware (sab routes yahan se mount hoti hain)
app.use("/api/v1", appRoutes);

// 5. Response Middleware — must run before notFoundHandler: it sends the
// response when a handler set res.locals.data, and calls next() otherwise
// so truly unmatched routes still fall through to the 404 handler below.
app.use(asyncHandler(responseMiddleware));

// 6. 404 Handler (unmatched routes)
app.use(notFoundHandler);

// 7. Global Error Handler Middleware (Parses stack line errors)
app.use(globalErrorHandler);

// Connects DB + Redis, initializes Socket.IO, then starts the shared HTTP server
bootstrap(httpServer, PORT);

export { app, httpServer };
export default app;
