import express, { Application } from 'express';
import helmet, { HelmetOptions } from 'helmet';
import cors, { CorsOptions } from 'cors';
import Boom from '@hapi/boom';

const CORS_METHODS = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'];
const CORS_ALLOWED_HEADERS = ['Content-Type', 'Authorization', 'X-Requested-With'];

const parseAllowedOrigins = (raw: string): string[] => {
    const trimmed = raw.trim();
    return trimmed ? trimmed.split(',').map((origin) => origin.trim()) : ['*'];
};

const allowedOrigins = parseAllowedOrigins(process.env.ALLOWED_ORIGINS ?? '*');

const isOriginAllowed = (origin?: string): boolean =>
    !origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin);

const helmetOptions: HelmetOptions = {
    contentSecurityPolicy: process.env.NODE_ENV === 'production',
    crossOriginEmbedderPolicy: false,
};

const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
            callback(null, true);
        } else {
            callback(Boom.forbidden(`CORS Error: Origin ${origin} not allowed`));
        }
    },
    methods: CORS_METHODS,
    allowedHeaders: CORS_ALLOWED_HEADERS,
    credentials: true,
};

/**
 * Applies Security Headers (Helmet), CORS policy, and Express Body Parsers
 */
export const applySecurityMiddlewares = (app: Application): void => {
    app.use(helmet(helmetOptions));
    app.use(cors(corsOptions));
    app.use(express.json());
    app.use(express.urlencoded({ extended: true }));
};

export default applySecurityMiddlewares;
