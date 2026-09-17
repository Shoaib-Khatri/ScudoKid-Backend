import express, { Application } from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { envConfig } from '../config/db_connection';

const allowedOrigins = envConfig.ALLOWED_ORIGINS
    ? envConfig.ALLOWED_ORIGINS.split(',').map((origin) => origin.trim())
    : ['*'];

/**
 * Applies Security Headers (Helmet), CORS policies, and Express Body Parsers
 */
export const applySecurityMiddlewares = (app: Application): void => {
    // 1. Helmet Security Headers
    app.use(
        helmet({
            contentSecurityPolicy: process.env.NODE_ENV === 'production',
            crossOriginEmbedderPolicy: false,
        })
    );

    // 2. CORS Policy
    app.use(
        cors({
            origin: (origin, callback) => {
                if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
                    callback(null, true);
                } else {
                    callback(new Error(`CORS Error: Origin ${origin} not allowed`));
                }
            },
            methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
            allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
            credentials: true,
        })
    );

    // 3. Express Body Parsers (JSON & URL-Encoded)
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
};

export default applySecurityMiddlewares;
