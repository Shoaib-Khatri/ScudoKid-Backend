import multer, { StorageEngine, FileFilterCallback } from "multer";
import path from "path";
import fs from "fs";
import express, { Request } from "express";

// Upload Directory Setup
export const UPLOAD_DIR = path.join(__dirname, "../../uploads");
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

// Field name used for single-image uploads, and the URL prefix they're served under.
export const UPLOAD_FIELD_NAME = "image";
export const UPLOAD_URL_PREFIX = "/uploads";

// Static File Server Handler
export const serveUploads = express.static(UPLOAD_DIR);

// Config Constants
const ALLOWED_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/gif",
  "image/webp",
  "application/pdf",
  "application/json",
  "text/plain",
  "audio/mpeg",
  "audio/mp3",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/wav",
  "audio/wave",
  "audio/x-wav",
  "audio/ogg",
  "audio/webm",
  "audio/3gpp",
]);
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

// Storage Configuration
const storage: StorageEngine = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname);
    const sanitizedName = path.basename(file.originalname, ext).replace(/\W+/g, "_");
    cb(null, `${sanitizedName}-${Date.now()}${ext}`);
  },
});

// File Filter Helper
const fileFilter = (_req: Request, file: Express.Multer.File, cb: FileFilterCallback) => {
  if (ALLOWED_MIME_TYPES.has(file.mimetype)) {
    cb(null, true);
  } else {
    cb(
      new Error(
        `Invalid file type '${file.mimetype}'. Allowed: JPEG, PNG, GIF, WEBP, PDF, JSON, TXT.`,
      ),
    );
  }
};

// Core Multer Upload Instance
export const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_FILE_SIZE },
});
