import express, { Application, Request, Response } from 'express';
import dotenv from 'dotenv';
import applySecurityMiddlewares from '../middlewares/security';
import responseMiddleware from '../middlewares/response';
import { serveUploads } from '../middlewares/upload';
import { globalErrorHandler } from '../middlewares/global';
import { asyncHandler } from '../middlewares/async';
import appRoutes from './routes';
import { connectDatabase, syncDatabase, envConfig } from '../config/db_connection';

// Load environment variables
dotenv.config();

const app: Application = express();
const PORT = envConfig.PORT;

// 1. Apply Security, CORS, Helmet, and Body Parser Middlewares
applySecurityMiddlewares(app);

// 2. Serve Static Upload Files Middleware
app.use('/uploads', serveUploads);

// 3. Health Check Route
app.get(
    '/',
    asyncHandler(async (_req: Request, res: Response): Promise<void> => {
        res.locals.data = { server: 'ScudoKid Backend API', version: '1.0.0' };
        res.locals.message = 'success';
    })
);

// 4. Central Route Middleware (sab routes yahan se mount hoti hain)
app.use('/api', appRoutes);

// 5. Response Middleware (Wrapped with asyncHandler)
app.use(asyncHandler(responseMiddleware));

// 6. Global Error Handler Middleware (Parses stack line errors)
app.use(globalErrorHandler);

// Start Express Server
const startServer = async (): Promise<void> => {
    try {
        await connectDatabase();
        await syncDatabase();

        app.listen(PORT, () => {
            console.log(`🚀 ScudoKid Backend server listening on port ${PORT}`);
            console.log(`   Local URL: http://localhost:${PORT}`);
            console.log(`   Environment: ${envConfig.NODE_ENV || 'development'}`);
        });
    } catch (error: any) {
        console.error('❌ Server failed to start:', error);

        if (process.env.NODE_ENV === 'production') {
            process.exit(1);
        }

        // Development: keep API alive so nodemon keeps showing Sequelize errors on reload
        app.listen(PORT, () => {
            console.log(`🚀 ScudoKid Backend server listening on port ${PORT} (DB disconnected)`);
        });
    }
};

startServer();

export default app;
