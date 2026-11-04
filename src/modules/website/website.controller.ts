import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { WebsiteService } from "./website.service";

// ==================== WEBSITES ====================

// Parent adds or configures a blocked website for child (Parent JWT)
export const addBlockedWebsiteHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.addBlockedWebsite(parentId, childId, req.body);
    respond(res, result, 201);
  },
);

// Parent updates blocked website settings (Parent JWT)
export const updateBlockedWebsiteHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, websiteId } = req.params;

    const result = await WebsiteService.updateBlockedWebsite(parentId, childId, websiteId, req.body);
    respond(res, result, 200);
  },
);

// Parent quickly toggles domain blocking (Parent JWT)
export const toggleWebsiteBlockHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.toggleWebsiteBlock(parentId, childId, req.body);
    respond(res, result, 200);
  },
);

// Parent deletes a website blocking rule (Parent JWT)
export const removeBlockedWebsiteHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, websiteId } = req.params;

    const result = await WebsiteService.removeBlockedWebsite(parentId, childId, websiteId);
    respond(res, result, 200);
  },
);

// Parent retrieves all website blocking rules for a child (Parent JWT)
export const getChildWebsitesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.getChildWebsites(parentId, childId);
    respond(res, result, 200);
  },
);

// Child device retrieves its own active blocked website rules (Child JWT)
export const getDeviceWebsitesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await WebsiteService.getDeviceBlockedWebsites(childId);
    respond(res, result, 200);
  },
);

// Child device reports an intercepted/blocked website attempt (Child JWT)
export const recordWebsiteAttemptHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;
    const childName = req.child!.name;

    const result = await WebsiteService.recordWebsiteAccessAttempt(
      childId,
      parentId,
      childName,
      req.body,
    );
    respond(res, result, 201);
  },
);

// Parent retrieves history of blocked website attempts for a child (Parent JWT)
export const getChildAccessAttemptsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;

    const result = await WebsiteService.getChildAccessAttempts(parentId, childId, page, limit);
    respond(res, result, 200);
  },
);

// ==================== CATEGORIES ====================

// Parent retrieves all categories (presets + custom) for a child (Parent JWT)
export const getChildCategoriesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.getChildCategories(parentId, childId);
    respond(res, result, 200);
  },
);

// Parent creates a new custom category (Parent JWT)
export const addCustomCategoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.addCustomCategory(parentId, childId, req.body);
    respond(res, result, 201);
  },
);

// Parent blocks or unblocks a category (Parent JWT)
export const toggleCategoryBlockHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.toggleCategoryBlock(parentId, childId, req.body);
    respond(res, result, 200);
  },
);

// Parent deletes a custom category (Parent JWT)
export const deleteCustomCategoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, categoryId } = req.params;

    const result = await WebsiteService.deleteCustomCategory(parentId, childId, categoryId);
    respond(res, result, 200);
  },
);

// ==================== 📊 ANALYTICS & DASHBOARD ====================

// Parent retrieves web activity analytics & insights dashboard (Parent JWT)
export const getWebActivityAnalyticsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const timeframe = req.query.timeframe ? String(req.query.timeframe) : "week";

    const result = await WebsiteService.getWebActivityAnalytics(parentId, childId, timeframe);
    respond(res, result, 200);
  },
);

// ==================== 📧 EMAIL / WEEKLY DIGEST ====================

// Parent triggers sending weekly safety digest to email (Parent JWT)
export const sendWeeklyDigestEmailHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await WebsiteService.sendWeeklyDigestEmail(parentId, childId);
    respond(res, result, 200);
  },
);
