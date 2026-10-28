import path from "node:path";
import fs from "node:fs";
import { UPLOAD_DIR, UPLOAD_URL_PREFIX } from "../middleware/upload.middleware";
import { logger } from "../config/logger";
import { IInstalledAppPayload } from "../interfaces/app.interface";

const ICONS_SUBDIR = "icons";
export const ICONS_DIR = path.join(UPLOAD_DIR, ICONS_SUBDIR);

// Ensure icons folder exists
if (!fs.existsSync(ICONS_DIR)) {
  fs.mkdirSync(ICONS_DIR, { recursive: true });
}

/**
 * Sanitizes a package name into a filesystem-safe file basename.
 */
export const sanitizePackageName = (packageName: string): string => {
  return packageName.replace(/[^a-zA-Z0-9._-]/g, "_");
};

/**
 * Returns the absolute filesystem path for an app's icon.
 */
export const getAppIconPath = (packageName: string): string => {
  const safePkg = sanitizePackageName(packageName);
  return path.join(ICONS_DIR, `${safePkg}.png`);
};

/**
 * Checks whether an icon file exists on disk for the given package name,
 * trying both the sanitized name and dot-to-underscore formats.
 * Returns the public URL if found, or null otherwise.
 */
export const findExistingAppIconUrl = (packageName: string): string | null => {
  const safePkg = sanitizePackageName(packageName);
  const candidate1 = `${safePkg}.png`;
  const candidate2 = `${packageName.replace(/[^a-zA-Z0-9]/g, "_")}.png`;
  const candidates = Array.from(new Set([candidate1, candidate2]));

  for (const filename of candidates) {
    const fullPath = path.join(ICONS_DIR, filename);
    if (fs.existsSync(fullPath)) {
      try {
        const stats = fs.statSync(fullPath);
        if (stats.size > 0) {
          return `${UPLOAD_URL_PREFIX}/${ICONS_SUBDIR}/${filename}`;
        }
      } catch {
        // continue
      }
    }
  }
  return null;
};

/**
 * Returns the public URL path for an app's icon.
 */
export const getAppIconUrl = (packageName: string): string => {
  const existing = findExistingAppIconUrl(packageName);
  if (existing) return existing;
  const safePkg = sanitizePackageName(packageName);
  return `${UPLOAD_URL_PREFIX}/${ICONS_SUBDIR}/${safePkg}.png`;
};

/**
 * Checks whether an icon file already exists on disk and is non-empty.
 */
export const hasAppIcon = (packageName: string): boolean => {
  return findExistingAppIconUrl(packageName) !== null;
};

/**
 * Saves a binary icon file (uploaded via Multer) to disk at uploads/icons/<safePkg>.png.
 * Cleans up any temporary upload file if stored in UPLOAD_DIR. Returns the public URL.
 */
export const saveBinaryAppIcon = async (
  packageName: string,
  file: Express.Multer.File,
): Promise<string> => {
  const targetPath = getAppIconPath(packageName);
  const publicUrl = getAppIconUrl(packageName);

  try {
    if (file.path) {
      await fs.promises.copyFile(file.path, targetPath);
      if (path.resolve(file.path) !== path.resolve(targetPath)) {
        await fs.promises.unlink(file.path).catch(() => {});
      }
    } else if (file.buffer) {
      await fs.promises.writeFile(targetPath, file.buffer);
    } else {
      throw new Error("No file content received.");
    }

    return publicUrl;
  } catch (err) {
    logger.error({ err, packageName }, "Failed to save binary app icon to disk");
    throw err;
  }
};

/**
 * Saves a base64 app icon to disk (uploads/icons/<packageName>.png)
 * and returns its public URL path.
 *
 * If the file already exists on disk, it reuses the file without re-writing (deduplication).
 * If the input is already a URL or empty, it returns it as-is.
 */
export const saveAppIcon = async (
  packageName: string,
  iconData?: string | null,
): Promise<string | null> => {
  if (!iconData || !iconData.trim()) {
    return null;
  }

  const trimmed = iconData.trim();

  // If it's already an HTTP URL or local uploads path, return it directly
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("/uploads/")
  ) {
    return trimmed;
  }

  try {
    const targetPath = getAppIconPath(packageName);
    const publicUrl = getAppIconUrl(packageName);

    // Deduplication: if the icon already exists and is non-empty, reuse it!
    if (hasAppIcon(packageName)) {
      return publicUrl;
    }

    // Strip Data URI scheme if present (e.g. data:image/png;base64,)
    let rawBase64 = trimmed;
    if (trimmed.startsWith("data:")) {
      const commaIndex = trimmed.indexOf(",");
      if (commaIndex !== -1) {
        rawBase64 = trimmed.slice(commaIndex + 1);
      }
    }

    const buffer = Buffer.from(rawBase64, "base64");
    if (buffer.length === 0) {
      return null;
    }

    await fs.promises.writeFile(targetPath, buffer);
    return publicUrl;
  } catch (err) {
    logger.warn({ err, packageName }, "Failed to save app icon to disk");
    return null;
  }
};

/**
 * Processes an array of installed app payloads:
 * - If base64 icon data is provided, saves it to disk and assigns the URL.
 * - If no icon is provided, checks if an icon is already cached on disk and attaches its URL.
 */
export const processAppIcons = async (
  apps: IInstalledAppPayload[],
): Promise<IInstalledAppPayload[]> => {
  return Promise.all(
    apps.map(async (app) => {
      if (app.icon) {
        const iconUrl = await saveAppIcon(app.packageName, app.icon);
        return {
          ...app,
          icon: iconUrl ?? undefined,
        };
      }
      if (hasAppIcon(app.packageName)) {
        return {
          ...app,
          icon: getAppIconUrl(app.packageName),
        };
      }
      return app;
    }),
  );
};
