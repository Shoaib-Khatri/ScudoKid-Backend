import fs from "node:fs";
import path from "node:path";
import Boom from "@hapi/boom";
import { SOCKET_EVENTS } from "../../constant/socket";
import { emitToDevice, emitToUser } from "../../socket";
import { FirebaseService } from "../../services/firebase.service";
import { sendEmail } from "../../services/email.service";
import { User } from "../../models/User";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { WebsiteRepository } from "./website.repository";
import { NotificationService } from "../notification/notification.service";
import { WebsiteValidator } from "./validate";
import { PRESET_CATEGORIES } from "../../helpers/categories";
import {
  IAddBlockedWebsitePayload,
  IUpdateBlockedWebsitePayload,
  IToggleWebsiteBlockPayload,
  IRecordWebsiteAttemptPayload,
  IAddCategoryPayload,
  IToggleCategoryBlockPayload,
  IBlockedWebsiteResponse,
  IBlockedWebsitesListResponse,
  IWebsiteAttemptsListResponse,
  ICategoriesListResponse,
  ICategoryItemResponse,
  IWebActivityAnalyticsResponse,
  ISendDigestEmailResponse,
  IBlockedWebsiteAttributes,
  IWebsiteAccessLogAttributes,
} from "../../interfaces/website.interface";

// ==================== WEBSITES ====================

/**
 * Parent adds or updates a blocked website entry for a child.
 * Dispatches instant Socket event + high-priority silent FCM push to child device.
 */
export const addBlockedWebsite = async (
  parentId: string,
  childId: string,
  rawPayload: IAddBlockedWebsitePayload,
): Promise<IBlockedWebsiteResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const validated = WebsiteValidator.ensureAddWebsitePayload(rawPayload);

  const { website } = await WebsiteRepository.upsertBlockedWebsite(childId, validated);
  const websiteData = website.toJSON() as IBlockedWebsiteAttributes;

  const eventName = validated.isBlocked
    ? SOCKET_EVENTS.WEBSITE_BLOCKED
    : SOCKET_EVENTS.WEBSITE_UNBLOCKED;
  const pushType = validated.isBlocked ? "BLOCK_WEBSITE" : "UNBLOCK_WEBSITE";
  const timestamp = new Date().toISOString();

  const commandPayload = {
    websiteId: website.id,
    domain: website.domain,
    url: website.url,
    title: website.title,
    isBlocked: website.isBlocked,
    timestamp,
  };

  emitToDevice(childId, eventName, commandPayload);
  await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);

  return {
    childId,
    website: websiteData,
    message: `Website ${website.domain} was ${website.isBlocked ? "blocked" : "unblocked"} successfully.`,
  };
};

/**
 * Parent updates an existing blocked website's settings (title, category, isBlocked).
 */
export const updateBlockedWebsite = async (
  parentId: string,
  childId: string,
  websiteId: string,
  rawPayload: IUpdateBlockedWebsitePayload,
): Promise<IBlockedWebsiteResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  WebsiteValidator.ensureId(websiteId, "Website ID");
  const validated = WebsiteValidator.ensureUpdateWebsitePayload(rawPayload);

  const updatedWebsite = await WebsiteRepository.updateBlockedWebsiteById(
    websiteId,
    childId,
    validated,
  );
  if (!updatedWebsite) {
    throw Boom.notFound("Blocked website entry not found.");
  }

  const websiteData = updatedWebsite.toJSON() as IBlockedWebsiteAttributes;

  if (validated.isBlocked !== undefined) {
    const eventName = validated.isBlocked
      ? SOCKET_EVENTS.WEBSITE_BLOCKED
      : SOCKET_EVENTS.WEBSITE_UNBLOCKED;
    const pushType = validated.isBlocked ? "BLOCK_WEBSITE" : "UNBLOCK_WEBSITE";
    const timestamp = new Date().toISOString();

    const commandPayload = {
      websiteId: updatedWebsite.id,
      domain: updatedWebsite.domain,
      url: updatedWebsite.url,
      title: updatedWebsite.title,
      isBlocked: updatedWebsite.isBlocked,
      timestamp,
    };

    emitToDevice(childId, eventName, commandPayload);
    await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);
  }

  return {
    childId,
    website: websiteData,
    message: "Blocked website entry updated successfully.",
  };
};

/**
 * Parent quickly toggles domain blocking.
 */
export const toggleWebsiteBlock = async (
  parentId: string,
  childId: string,
  rawPayload: IToggleWebsiteBlockPayload,
): Promise<IBlockedWebsiteResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const validated = WebsiteValidator.ensureToggleBlockPayload(rawPayload);

  const website = await WebsiteRepository.setWebsiteBlockStatusByDomain(
    childId,
    validated.domain,
    validated.isBlocked,
  );
  const websiteData = website.toJSON() as IBlockedWebsiteAttributes;

  const eventName = validated.isBlocked
    ? SOCKET_EVENTS.WEBSITE_BLOCKED
    : SOCKET_EVENTS.WEBSITE_UNBLOCKED;
  const pushType = validated.isBlocked ? "BLOCK_WEBSITE" : "UNBLOCK_WEBSITE";
  const timestamp = new Date().toISOString();

  const commandPayload = {
    websiteId: website.id,
    domain: website.domain,
    title: website.title,
    isBlocked: website.isBlocked,
    timestamp,
  };

  emitToDevice(childId, eventName, commandPayload);
  await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);

  return {
    childId,
    website: websiteData,
    message: `Website ${website.domain} was ${validated.isBlocked ? "blocked" : "unblocked"} successfully.`,
  };
};

/**
 * Parent deletes a website block rule completely for a child.
 */
export const removeBlockedWebsite = async (
  parentId: string,
  childId: string,
  websiteId: string,
): Promise<{ childId: string; websiteId: string; message: string }> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  WebsiteValidator.ensureId(websiteId, "Website ID");

  const existing = await WebsiteRepository.findWebsiteByIdAndChild(websiteId, childId);
  if (!existing) {
    throw Boom.notFound("Blocked website entry not found.");
  }

  const domain = existing.domain;
  await WebsiteRepository.deleteBlockedWebsite(websiteId, childId);

  const commandPayload = {
    websiteId,
    domain,
    isBlocked: false,
    timestamp: new Date().toISOString(),
  };

  emitToDevice(childId, SOCKET_EVENTS.WEBSITE_UNBLOCKED, commandPayload);
  await FirebaseService.sendDataPushToChild(childId, "UNBLOCK_WEBSITE", commandPayload);

  return {
    childId,
    websiteId,
    message: `Website rule for ${domain} was removed successfully.`,
  };
};

/**
 * Parent lists all website rules configured for their child.
 */
export const getChildWebsites = async (
  parentId: string,
  childId: string,
): Promise<IBlockedWebsitesListResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const websites = await WebsiteRepository.findBlockedWebsitesByChildId(childId);
  const serialized = websites.map((w) => w.toJSON() as IBlockedWebsiteAttributes);

  return {
    childId,
    total: serialized.length,
    websites: serialized,
    message:
      serialized.length > 0
        ? "Configured websites retrieved successfully."
        : "No website blocking rules configured yet.",
  };
};

// ==================== CATEGORIES ====================

/**
 * Parent retrieves all categories for a child, combining preset categories and custom categories.
 */
export const getChildCategories = async (
  parentId: string,
  childId: string,
): Promise<ICategoriesListResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  const savedCategories = await WebsiteRepository.findAllCategoriesByChildId(childId);
  const savedMap = new Map<string, { id: string; isBlocked: boolean; description?: string | null; isCustom: boolean }>();
  savedCategories.forEach((cat) => {
    savedMap.set(cat.name.toLowerCase(), {
      id: cat.id,
      isBlocked: Boolean(cat.isBlocked),
      description: cat.description,
      isCustom: Boolean(cat.isCustom),
    });
  });

  const categories: ICategoryItemResponse[] = [];

  // 1. Preset Categories
  for (const preset of PRESET_CATEGORIES) {
    const saved = savedMap.get(preset.name.toLowerCase());
    categories.push({
      id: saved?.id || preset.name.toLowerCase().replace(/\s+/g, "-"),
      name: preset.name,
      description: saved?.description || preset.description,
      isBlocked: saved ? saved.isBlocked : false,
      isCustom: false,
      domainCount: preset.defaultDomains.length,
    });
    savedMap.delete(preset.name.toLowerCase());
  }

  // 2. Custom Categories created by parent
  for (const [, custom] of savedMap.entries()) {
    const orig = savedCategories.find((c) => c.id === custom.id);
    if (orig && custom.isCustom) {
      categories.push({
        id: orig.id,
        name: orig.name,
        description: orig.description,
        isBlocked: custom.isBlocked,
        isCustom: true,
        domainCount: 0,
      });
    }
  }

  const blockedCount = categories.filter((c) => c.isBlocked).length;

  return {
    childId,
    total: categories.length,
    blockedCount,
    categories,
    message: "Categories retrieved successfully.",
  };
};

/**
 * Parent creates a new custom category with optional initial domains.
 */
export const addCustomCategory = async (
  parentId: string,
  childId: string,
  rawPayload: IAddCategoryPayload,
): Promise<{ childId: string; category: ICategoryItemResponse; message: string }> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const validated = WebsiteValidator.ensureAddCategoryPayload(rawPayload);

  const category = await WebsiteRepository.upsertCategory(
    childId,
    validated.name,
    validated.description,
    validated.isBlocked,
    true,
  );

  // If initial domains were provided, upsert them tagged with this category
  for (const domain of validated.domains) {
    await WebsiteRepository.upsertBlockedWebsite(childId, {
      domain,
      category: validated.name,
      isBlocked: validated.isBlocked,
      title: domain,
    });
  }

  const allBlockedDomains = await WebsiteRepository.resolveAllBlockedDomainsForChild(childId);
  const eventName = validated.isBlocked
    ? SOCKET_EVENTS.CATEGORY_BLOCKED
    : SOCKET_EVENTS.CATEGORY_UNBLOCKED;
  const pushType = validated.isBlocked ? "BLOCK_CATEGORY" : "UNBLOCK_CATEGORY";

  const payload = {
    categoryId: category.id,
    categoryName: category.name,
    isBlocked: category.isBlocked,
    blockedDomains: allBlockedDomains,
    timestamp: new Date().toISOString(),
  };

  emitToDevice(childId, eventName, payload);
  await FirebaseService.sendDataPushToChild(childId, pushType, payload);

  return {
    childId,
    category: {
      id: category.id,
      name: category.name,
      description: category.description,
      isBlocked: category.isBlocked,
      isCustom: true,
      domainCount: validated.domains.length,
    },
    message: `Custom category "${category.name}" created successfully.`,
  };
};

/**
 * Parent toggles blocking for a category (preset or custom).
 */
export const toggleCategoryBlock = async (
  parentId: string,
  childId: string,
  rawPayload: IToggleCategoryBlockPayload,
): Promise<{ childId: string; categoryName: string; isBlocked: boolean; message: string }> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const validated = WebsiteValidator.ensureToggleCategoryPayload(rawPayload);

  // Check if preset
  const preset = PRESET_CATEGORIES.find(
    (p) => p.name.toLowerCase() === validated.name.toLowerCase(),
  );

  const category = await WebsiteRepository.upsertCategory(
    childId,
    preset ? preset.name : validated.name,
    preset?.description,
    validated.isBlocked,
    !preset,
  );

  // If preset, also pre-seed/update its default domains in BlockedWebsite
  if (preset) {
    for (const domain of preset.defaultDomains) {
      await WebsiteRepository.upsertBlockedWebsite(childId, {
        domain,
        title: domain,
        category: preset.name,
        isBlocked: validated.isBlocked,
      });
    }
  }

  const allBlockedDomains = await WebsiteRepository.resolveAllBlockedDomainsForChild(childId);
  const eventName = validated.isBlocked
    ? SOCKET_EVENTS.CATEGORY_BLOCKED
    : SOCKET_EVENTS.CATEGORY_UNBLOCKED;
  const pushType = validated.isBlocked ? "BLOCK_CATEGORY" : "UNBLOCK_CATEGORY";

  const commandPayload = {
    categoryId: category.id,
    categoryName: category.name,
    isBlocked: validated.isBlocked,
    blockedDomains: allBlockedDomains,
    timestamp: new Date().toISOString(),
  };

  emitToDevice(childId, eventName, commandPayload);
  await FirebaseService.sendDataPushToChild(childId, pushType, commandPayload);

  return {
    childId,
    categoryName: category.name,
    isBlocked: validated.isBlocked,
    message: `Category "${category.name}" was ${validated.isBlocked ? "blocked" : "unblocked"} successfully.`,
  };
};

/**
 * Parent deletes a custom category.
 */
export const deleteCustomCategory = async (
  parentId: string,
  childId: string,
  categoryId: string,
): Promise<{ childId: string; categoryId: string; message: string }> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  WebsiteValidator.ensureId(categoryId, "Category ID");

  const existing = await WebsiteRepository.findCategoryByIdAndChild(categoryId, childId);
  if (!existing) {
    throw Boom.notFound("Category not found.");
  }
  if (!existing.isCustom) {
    throw Boom.badRequest("Preset system categories cannot be deleted, but they can be unblocked.");
  }

  const categoryName = existing.name;
  await WebsiteRepository.deleteCategoryById(categoryId, childId);

  const allBlockedDomains = await WebsiteRepository.resolveAllBlockedDomainsForChild(childId);
  const commandPayload = {
    categoryId,
    categoryName,
    isBlocked: false,
    blockedDomains: allBlockedDomains,
    timestamp: new Date().toISOString(),
  };

  emitToDevice(childId, SOCKET_EVENTS.CATEGORY_UNBLOCKED, commandPayload);
  await FirebaseService.sendDataPushToChild(childId, "UNBLOCK_CATEGORY", commandPayload);

  return {
    childId,
    categoryId,
    message: `Category "${categoryName}" was removed successfully.`,
  };
};

// ==================== DEVICE POLICY SYNC ====================

/**
 * Child device retrieves its complete active blocked rules (child JWT).
 * Resolves both individually blocked domains and active preset category domains.
 */
export const getDeviceBlockedWebsites = async (
  childId: string,
): Promise<{
  childId: string;
  blockedDomains: string[];
  total: number;
  message: string;
}> => {
  const domains = await WebsiteRepository.resolveAllBlockedDomainsForChild(childId);
  return {
    childId,
    blockedDomains: domains,
    total: domains.length,
    message: "Active blocked domains retrieved successfully.",
  };
};

// ==================== ATTEMPTS & LOGGING ====================

/**
 * Records an intercepted/blocked website access attempt made by the child.
 */
export const recordWebsiteAccessAttempt = async (
  childId: string,
  parentId: string,
  childName: string,
  rawPayload: IRecordWebsiteAttemptPayload,
): Promise<{ attempt: IWebsiteAccessLogAttributes; message: string }> => {
  const validated = WebsiteValidator.ensureRecordAttemptPayload(rawPayload);

  const log = await WebsiteRepository.createAccessLog(childId, {
    url: validated.url,
    domain: validated.domain,
    category: validated.category,
    browser: validated.browser,
    attemptedAt: validated.attemptedAt,
  });

  const alertPayload = {
    childId,
    childName,
    url: validated.url,
    domain: validated.domain,
    category: validated.category,
    browser: validated.browser,
    attemptedAt: validated.attemptedAt.toISOString(),
    message: `${childName} tried to visit blocked website: ${validated.domain}`,
  };

  emitToUser(parentId, SOCKET_EVENTS.WEBSITE_ATTEMPT_BLOCKED, alertPayload);

  NotificationService.dispatchNotification({
    parentId,
    childId,
    type: "WEBSITE_BLOCKED",
    title: "Blocked Website Attempt",
    message: `${childName} tried to visit blocked website: ${validated.domain}${validated.category ? ` (${validated.category})` : ""}`,
    severity: "warning",
    data: alertPayload,
  }).catch(() => {});

  return {
    attempt: log.toJSON() as IWebsiteAccessLogAttributes,
    message: `Attempt to visit ${validated.domain} recorded and parent notified.`,
  };
};

/**
 * Parent views history of blocked website attempts for a child.
 */
export const getChildAccessAttempts = async (
  parentId: string,
  childId: string,
  page = 1,
  limit = 20,
): Promise<IWebsiteAttemptsListResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  const { rows, count } = await WebsiteRepository.findAccessLogsByChildId(childId, page, limit);

  return {
    childId,
    total: count,
    page,
    limit,
    attempts: rows,
    message:
      rows.length > 0
        ? "Website access attempts retrieved successfully."
        : "No blocked website access attempts recorded yet.",
  };
};

// ==================== 📊 WEB ACTIVITY & INSIGHTS DASHBOARD ====================

/**
 * Generates aggregated web activity analytics for the parent dashboard:
 * - Top blocked attempts with counts
 * - Daily trend charts (past 7 days)
 * - Category breakdown with percentages
 * - Peak attempt hours & most active browser
 * - Highlight headline: "Child tried to visit TikTok 14 times today."
 */
export const getWebActivityAnalytics = async (
  parentId: string,
  childId: string,
  timeframe = "week",
): Promise<IWebActivityAnalyticsResponse> => {
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const { startDate, periodLabel } = WebsiteValidator.parseTimeframeStartDate(timeframe);

  const [totalAttempts, topBlocked, browsingTrends, categoryBreakdown, browser, peakHour] =
    await Promise.all([
      WebsiteRepository.getAccessLogsCount(childId, startDate),
      WebsiteRepository.getTopBlockedDomains(childId, startDate, 5),
      WebsiteRepository.getDailyTrends(childId, 7),
      WebsiteRepository.getCategoryBreakdown(childId, startDate),
      WebsiteRepository.getMostActiveBrowser(childId, startDate),
      WebsiteRepository.getPeakHour(childId, startDate),
    ]);

  let headline = `No blocked website attempts recorded for ${child.name} (${periodLabel}).`;
  if (topBlocked.length > 0) {
    headline = `${child.name} tried to visit ${topBlocked[0].domain} ${topBlocked[0].count} times (${periodLabel}).`;
  }

  return {
    childId,
    analytics: {
      childId,
      timeframe: periodLabel,
      totalBlockedAttempts: totalAttempts,
      topBlockedAttempts: topBlocked,
      headline,
      browsingTrends,
      categoryBreakdown,
      mostActiveBrowser: browser,
      peakHour,
    },
    message: "Web activity analytics generated successfully.",
  };
};

// ==================== 📧 EMAIL / WEEKLY DIGEST ====================

/**
 * Sends a weekly safety digest summary to the parent's email.
 */
export const sendWeeklyDigestEmail = async (
  parentId: string,
  childId: string,
): Promise<ISendDigestEmailResponse> => {
  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  const parent = await User.findByPk(parentId);

  if (!parent?.email) {
    throw Boom.badRequest("Parent email address not found on file.");
  }

  const weekAgo = new Date();
  weekAgo.setDate(weekAgo.getDate() - 7);

  const [totalAttempts, topBlocked, categoryBreakdown, peakHour] = await Promise.all([
    WebsiteRepository.getAccessLogsCount(childId, weekAgo),
    WebsiteRepository.getTopBlockedDomains(childId, weekAgo, 5),
    WebsiteRepository.getCategoryBreakdown(childId, weekAgo),
    WebsiteRepository.getPeakHour(childId, weekAgo),
  ]);

  const topAttemptDomain = topBlocked.length > 0 ? topBlocked[0].domain : "None";

  // Build Top Blocked HTML Rows
  let topBlockedRows = "";
  if (topBlocked.length === 0) {
    topBlockedRows = `<tr><td colspan="3" style="padding: 14px; text-align: center; color: #64748b;">No blocked website attempts this week! 🎉</td></tr>`;
  } else {
    topBlocked.forEach((item) => {
      topBlockedRows += `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 14px; font-weight: 600;">${item.domain}</td>
          <td style="padding: 10px 14px; color: #64748b;">${item.category}</td>
          <td style="padding: 10px 14px; text-align: right; color: #dc2626; font-weight: 700;">${item.count}</td>
        </tr>`;
    });
  }

  // Build Category Breakdown HTML Rows
  let categoryRows = "";
  if (categoryBreakdown.length === 0) {
    categoryRows = `<tr><td colspan="3" style="padding: 14px; text-align: center; color: #64748b;">No categories flagged this week.</td></tr>`;
  } else {
    categoryBreakdown.forEach((cat) => {
      categoryRows += `
        <tr style="border-bottom: 1px solid #f1f5f9;">
          <td style="padding: 10px 14px; font-weight: 600;">${cat.category}</td>
          <td style="padding: 10px 14px; text-align: right;">${cat.count}</td>
          <td style="padding: 10px 14px; text-align: right; color: #3b82f6; font-weight: 700;">${cat.percentage}%</td>
        </tr>`;
    });
  }

  // Read template
  const templatePath = path.join(__dirname, "../../templates/web-digest.html");
  let html = await fs.promises.readFile(templatePath, "utf-8");

  const parentName = parent.name || parent.email.split("@")[0];
  const periodLabel = "Past 7 Days";

  html = html
    .replace(/\{\{PARENT_NAME\}\}/g, parentName)
    .replace(/\{\{CHILD_NAME\}\}/g, child.name)
    .replace(/\{\{PERIOD\}\}/g, periodLabel)
    .replace(/\{\{TOTAL_BLOCKED\}\}/g, String(totalAttempts))
    .replace(/\{\{TOP_ATTEMPT_DOMAIN\}\}/g, topAttemptDomain)
    .replace(/\{\{PEAK_HOUR\}\}/g, peakHour)
    .replace(/\{\{TOP_BLOCKED_ROWS\}\}/g, topBlockedRows)
    .replace(/\{\{CATEGORY_ROWS\}\}/g, categoryRows)
    .replace(/\{\{YEAR\}\}/g, String(new Date().getFullYear()));

  await sendEmail({
    to: parent.email,
    subject: `🛡️ ScudoKid Weekly Safety Digest: ${child.name}'s Web Activity`,
    html,
  });

  return {
    childId,
    childName: child.name,
    emailSentTo: parent.email,
    period: periodLabel,
    totalBlockedAttempts: totalAttempts,
    topAttemptedDomain: topBlocked.length > 0 ? topBlocked[0].domain : null,
    message: `Weekly safety digest sent successfully to ${parent.email}.`,
  };
};

export const WebsiteService = {
  addBlockedWebsite,
  updateBlockedWebsite,
  toggleWebsiteBlock,
  removeBlockedWebsite,
  getChildWebsites,
  getChildCategories,
  addCustomCategory,
  toggleCategoryBlock,
  deleteCustomCategory,
  getDeviceBlockedWebsites,
  recordWebsiteAccessAttempt,
  getChildAccessAttempts,
  getWebActivityAnalytics,
  sendWeeklyDigestEmail,
};

export default WebsiteService;
