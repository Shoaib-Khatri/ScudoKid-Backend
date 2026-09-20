import multer, { StorageEngine, FileFilterCallback } from 'multer';
import path from 'path';
import fs from 'fs';
import express, { Request, Response, NextFunction, RequestHandler } from 'express';
import Boom from '@hapi/boom';

// Upload Directory Setup
export const UPLOAD_DIR = path.join(__dirname, '../../uploads');
if (!fs.existsSync(UPLOAD_DIR)) {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Static File Server Handler
export const serveUploads = express.static(UPLOAD_DIR);

// Config Constants
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/json',
    'text/plain',
]);
const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5MB

// Storage Configuration
const storage: StorageEngine = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname);
        const sanitizedName = path.basename(file.originalname, ext).replace(/\W+/g, '_');
        cb(null, `${sanitizedName}-${Date.now()}${ext}`);
    },
});

// File Filter Helper
const fileFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
    if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
        cb(null, true);
    } else {
        cb(new Error(`Invalid file type '${file.mimetype}'. Allowed: JPEG, PNG, GIF, WEBP, PDF, JSON, TXT.`));
    }
};

// Core Multer Upload Instance
export const upload = multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_FILE_SIZE },
});

/**
 * Single File Upload Middleware Wrapper:
 * - Processes file upload for field key (default: 'img').
 * - Throws Boom.badRequest if 'img' key or file is missing.
 */
export const uploadSingleImage = (fieldName = 'img'): RequestHandler => {
    const multerMiddleware = upload.single(fieldName);

    return (req: Request, res: Response, next: NextFunction) => {
        multerMiddleware(req, res, (err: any) => {
            if (err) {
                return next(err);
            }
            if (!req.file) {
                return next(Boom.badRequest(`Image file is required under field key '${fieldName}'`));
            }
            next();
        });
    };
};

export const uploadSingle = uploadSingleImage;
