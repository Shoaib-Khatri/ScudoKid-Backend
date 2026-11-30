import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { AppService } from "./app.service";

// Child device uploads its full installed-apps list (child JWT)
export const syncInstalledAppsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;
    const childName = req.child!.name;

    const result = await AppService.syncInstalledApps(childId, parentId, childName, req.body.apps);

    respond(res, result, 201);
  },
);

// Child device retrieves its own recorded installed apps (child JWT)
export const getInstalledAppsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await AppService.getInstalledApps(childId);

    respond(res, result);
  },
);

// Parent reads a child's installed apps (parent JWT)
export const getChildInstalledAppsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await AppService.getChildInstalledApps(parentId, childId);

    respond(res, result);
  },
);

// Child device uploads a single app icon in binary format (child JWT)
export const uploadAppIconHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const { packageName } = req.body;
    const file = req.file;

    const result = await AppService.uploadAppIcon(childId, packageName, file);

    respond(res, result, 200);
  },
);

// Parent remotely blocks or unblocks an app on a child device (parent JWT)
export const blockAppHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const { packageName, isBlocked } = req.body;

    const result = await AppService.blockApp(parentId, childId, packageName, isBlocked);

    respond(res, result, 200);
  },
);

// Child device reports real-time foreground app changes (child JWT)
export const recordForegroundAppHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;
    const childName = req.child!.name;

    const result = await AppService.recordForegroundApp(
      childId,
      parentId,
      childName,
      req.body,
    );

    respond(res, result, 200);
  },
);

// Child device syncs cumulative app usage records (child JWT)
export const syncAppUsageHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;
    const childName = req.child!.name;

    const result = await AppService.syncAppUsage(
      childId,
      parentId,
      childName,
      req.body,
    );

    respond(res, result, 200);
  },
);

// Parent retrieves daily app usage breakdown for a child (parent JWT)
export const getChildAppUsageHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const date = req.query.date as string | undefined;

    const result = await AppService.getChildAppUsage(parentId, childId, date);

    respond(res, result, 200);
  },
);

// Parent retrieves day-by-day usage history for a single app (parent JWT)
export const getChildAppUsageHistoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const { packageName, days } = req.query;

    const result = await AppService.getChildAppUsageHistory(parentId, childId, packageName, days);

    respond(res, result, 200);
  },
);

// Parent checks which app is currently open on child's device (parent JWT)
export const getCurrentOpenAppHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await AppService.getCurrentOpenApp(parentId, childId);

    respond(res, result, 200);
  },
);
