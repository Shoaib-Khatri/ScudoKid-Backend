import { Request } from "express";
import { IClientInfo } from "../interfaces/user.interface";

const PLATFORM_PATTERNS: Array<[RegExp, string]> = [
  [/android/i, "Android"],
  [/iphone|ipad|ipod/i, "iOS"],
  [/windows/i, "Windows"],
  [/macintosh|mac os x/i, "macOS"],
  [/linux/i, "Linux"],
];

const detectPlatform = (userAgent: string): string =>
  PLATFORM_PATTERNS.find(([pattern]) => pattern.test(userAgent))?.[1] || "Web";

/**
 * Extracts device, OS, platform, IP, and user-agent metadata from the Express Request.
 */
export const extractClientInfo = (req: Request): IClientInfo => {
  const userAgent = (req.headers["user-agent"] as string) || "";
  const platformHeader =
    (req.headers["x-platform"] as string) || (req.headers["sec-ch-ua-platform"] as string);
  const osHeader = (req.headers["x-os"] as string) || "";
  const ipAddress =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0].trim() ||
    req.socket.remoteAddress ||
    "";

  const platform = platformHeader ? platformHeader.replace(/"/g, "") : detectPlatform(userAgent);

  return {
    deviceInfo:
      (req.body?.deviceInfo as string) || (req.headers["x-device-info"] as string) || platform,
    platform,
    os: osHeader || platform,
    ipAddress,
    userAgent,
  };
};
