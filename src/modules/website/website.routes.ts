import { Router } from "express";
import {
  addBlockedWebsiteHandler,
  updateBlockedWebsiteHandler,
  toggleWebsiteBlockHandler,
  removeBlockedWebsiteHandler,
  getChildWebsitesHandler,
  getDeviceWebsitesHandler,
  recordWebsiteAttemptHandler,
  getChildAccessAttemptsHandler,
  getChildCategoriesHandler,
  addCustomCategoryHandler,
  toggleCategoryBlockHandler,
  deleteCustomCategoryHandler,
  getWebActivityAnalyticsHandler,
  sendWeeklyDigestEmailHandler,
} from "./website.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// ==================== CHILD DEVICE ROUTES ====================
// Child device reports an intercepted/blocked website attempt (Child JWT)
// (Must precede "/:childId" to avoid Express param collision)
router.post(
  "/attempt",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  recordWebsiteAttemptHandler,
);

// Child device retrieves its own active blocked website rules (Child JWT)
router.get(
  "/",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD]),
  getDeviceWebsitesHandler,
);

// ==================== PARENT ROUTES: ANALYTICS & DIGEST ====================
// Parent views web activity analytics & insights dashboard (Parent JWT)
router.get(
  "/:childId/analytics",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getWebActivityAnalyticsHandler,
);

// Parent triggers sending weekly safety digest to email (Parent JWT)
router.post(
  "/:childId/digest",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  sendWeeklyDigestEmailHandler,
);

// Parent retrieves history of blocked website attempts for a child (Parent JWT)
router.get(
  "/:childId/attempts",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildAccessAttemptsHandler,
);

// ==================== PARENT ROUTES: CATEGORIES ====================
// Parent retrieves all categories for a child (Parent JWT)
router.get(
  "/:childId/categories",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildCategoriesHandler,
);

// Parent creates a new custom category (Parent JWT)
router.post(
  "/:childId/categories",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  addCustomCategoryHandler,
);

// Parent toggles category blocking status (Parent JWT)
router.patch(
  "/:childId/categories/block",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  toggleCategoryBlockHandler,
);

// Parent deletes a custom category (Parent JWT)
router.delete(
  "/:childId/categories/:categoryId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  deleteCustomCategoryHandler,
);

// ==================== PARENT ROUTES: WEBSITES ====================
// Parent quickly toggles domain blocking status (Parent JWT)
router.patch(
  "/:childId/block",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  toggleWebsiteBlockHandler,
);

// Parent adds or configures a blocked website for child (Parent JWT)
router.post(
  "/:childId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  addBlockedWebsiteHandler,
);

// Parent retrieves all website blocking rules for a child (Parent JWT)
router.get(
  "/:childId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildWebsitesHandler,
);

// Parent updates blocked website settings (Parent JWT)
router.patch(
  "/:childId/:websiteId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  updateBlockedWebsiteHandler,
);

// Parent deletes a website blocking rule (Parent JWT)
router.delete(
  "/:childId/:websiteId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  removeBlockedWebsiteHandler,
);

export default router;
