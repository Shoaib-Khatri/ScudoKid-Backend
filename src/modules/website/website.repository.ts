import { Op } from "sequelize";
import { BlockedWebsite, BlockedWebsiteInstance } from "../../models/BlockedWebsite";
import { BlockedCategory, BlockedCategoryInstance } from "../../models/BlockedCategory";
import { WebsiteAccessLog, WebsiteAccessLogInstance } from "../../models/WebsiteAccessLog";
import { PRESET_CATEGORIES } from "../../helpers/categories";
import {
  IAddBlockedWebsitePayload,
  IUpdateBlockedWebsitePayload,
  IWebsiteAccessLogAttributes,
  ITopBlockedAttempt,
  IBrowsingTrendDay,
  ICategoryBreakdown,
} from "../../interfaces/website.interface";

// ==================== WEBSITES ====================

export const findBlockedWebsitesByChildId = async (
  childId: string,
): Promise<BlockedWebsiteInstance[]> => {
  return (await BlockedWebsite.findAll({
    where: { childId },
    order: [
      ["isBlocked", "DESC"],
      ["domain", "ASC"],
    ],
  })) as BlockedWebsiteInstance[];
};

export const findActiveBlockedDomains = async (childId: string): Promise<string[]> => {
  const records = await BlockedWebsite.findAll({
    where: { childId, isBlocked: true },
    attributes: ["domain"],
  });
  return records.map((r) => r.domain);
};

export const findWebsiteByIdAndChild = async (
  websiteId: string,
  childId: string,
): Promise<BlockedWebsiteInstance | null> => {
  return (await BlockedWebsite.findOne({
    where: { id: websiteId, childId },
  })) as BlockedWebsiteInstance | null;
};

export const findWebsiteByDomainAndChild = async (
  domain: string,
  childId: string,
): Promise<BlockedWebsiteInstance | null> => {
  return (await BlockedWebsite.findOne({
    where: { domain, childId },
  })) as BlockedWebsiteInstance | null;
};

export const upsertBlockedWebsite = async (
  childId: string,
  payload: IAddBlockedWebsitePayload,
): Promise<{ website: BlockedWebsiteInstance; isNew: boolean }> => {
  const existing = await findWebsiteByDomainAndChild(payload.domain, childId);

  if (existing) {
    const isBlocked = payload.isBlocked !== undefined ? payload.isBlocked : true;
    await existing.update({
      url: payload.url ?? existing.url,
      title: payload.title ?? existing.title,
      category: payload.category ?? existing.category,
      isBlocked,
      blockedAt: isBlocked ? existing.blockedAt || new Date() : null,
    });
    return { website: existing, isNew: false };
  }

  const isBlocked = payload.isBlocked !== undefined ? payload.isBlocked : true;
  const newWebsite = await BlockedWebsite.create({
    childId,
    domain: payload.domain,
    url: payload.url || null,
    title: payload.title || payload.domain,
    category: payload.category || "General",
    isBlocked,
    blockedAt: isBlocked ? new Date() : null,
  });

  return { website: newWebsite, isNew: true };
};

export const updateBlockedWebsiteById = async (
  websiteId: string,
  childId: string,
  updates: IUpdateBlockedWebsitePayload,
): Promise<BlockedWebsiteInstance | null> => {
  const website = await findWebsiteByIdAndChild(websiteId, childId);
  if (!website) return null;

  const patch: Record<string, unknown> = {};
  if (updates.title !== undefined) patch.title = updates.title;
  if (updates.category !== undefined) patch.category = updates.category;
  if (updates.isBlocked !== undefined) {
    patch.isBlocked = updates.isBlocked;
    patch.blockedAt = updates.isBlocked ? website.blockedAt || new Date() : null;
  }

  await website.update(patch);
  return website;
};

export const setWebsiteBlockStatusByDomain = async (
  childId: string,
  domain: string,
  isBlocked: boolean,
): Promise<BlockedWebsiteInstance> => {
  const existing = await findWebsiteByDomainAndChild(domain, childId);

  if (existing) {
    await existing.update({
      isBlocked,
      blockedAt: isBlocked ? new Date() : null,
    });
    return existing;
  }

  return (await BlockedWebsite.create({
    childId,
    domain,
    title: domain,
    category: "General",
    isBlocked,
    blockedAt: isBlocked ? new Date() : null,
  })) as BlockedWebsiteInstance;
};

export const deleteBlockedWebsite = async (
  websiteId: string,
  childId: string,
): Promise<boolean> => {
  const deletedCount = await BlockedWebsite.destroy({
    where: { id: websiteId, childId },
  });
  return deletedCount > 0;
};

// ==================== CATEGORIES ====================

export const findAllCategoriesByChildId = async (
  childId: string,
): Promise<BlockedCategoryInstance[]> => {
  return (await BlockedCategory.findAll({
    where: { childId },
    order: [
      ["isBlocked", "DESC"],
      ["name", "ASC"],
    ],
  })) as BlockedCategoryInstance[];
};

export const findCategoryByIdAndChild = async (
  categoryId: string,
  childId: string,
): Promise<BlockedCategoryInstance | null> => {
  return (await BlockedCategory.findOne({
    where: { id: categoryId, childId },
  })) as BlockedCategoryInstance | null;
};

export const findCategoryByNameAndChild = async (
  name: string,
  childId: string,
): Promise<BlockedCategoryInstance | null> => {
  return (await BlockedCategory.findOne({
    where: {
      childId,
      name: {
        [Op.iLike]: name,
      },
    },
  })) as BlockedCategoryInstance | null;
};

export const upsertCategory = async (
  childId: string,
  name: string,
  description?: string,
  isBlocked = true,
  isCustom = false,
): Promise<BlockedCategoryInstance> => {
  const existing = await findCategoryByNameAndChild(name, childId);

  if (existing) {
    await existing.update({
      description: description ?? existing.description,
      isBlocked,
      blockedAt: isBlocked ? existing.blockedAt || new Date() : null,
    });
    return existing;
  }

  return (await BlockedCategory.create({
    childId,
    name,
    description: description || null,
    isBlocked,
    isCustom,
    blockedAt: isBlocked ? new Date() : null,
  })) as BlockedCategoryInstance;
};

export const deleteCategoryById = async (
  categoryId: string,
  childId: string,
): Promise<boolean> => {
  const deletedCount = await BlockedCategory.destroy({
    where: { id: categoryId, childId },
  });
  return deletedCount > 0;
};

/**
 * Resolves all blocked domains for a child device, aggregating:
 * 1. Individual blocked websites where isBlocked = true.
 * 2. Domains belonging to any active blocked categories (presets or custom).
 */
export const resolveAllBlockedDomainsForChild = async (childId: string): Promise<string[]> => {
  const [individualBlocked, blockedCategories] = await Promise.all([
    BlockedWebsite.findAll({
      where: { childId, isBlocked: true },
      attributes: ["domain"],
    }),
    BlockedCategory.findAll({
      where: { childId, isBlocked: true },
      attributes: ["name"],
    }),
  ]);

  const domainSet = new Set<string>();

  // Add individual blocked domains
  individualBlocked.forEach((w) => {
    if (w.domain) domainSet.add(w.domain.toLowerCase());
  });

  // Add preset category domains for active blocked categories
  const activeCategoryNames = new Set(blockedCategories.map((c) => c.name.toLowerCase()));
  for (const preset of PRESET_CATEGORIES) {
    if (activeCategoryNames.has(preset.name.toLowerCase())) {
      preset.defaultDomains.forEach((d) => domainSet.add(d.toLowerCase()));
    }
  }

  return Array.from(domainSet);
};

// ==================== ACCESS LOGS & ANALYTICS ====================

export const createAccessLog = async (
  childId: string,
  payload: { url: string; domain: string; category?: string; browser?: string; attemptedAt: Date },
): Promise<WebsiteAccessLogInstance> => {
  return (await WebsiteAccessLog.create({
    childId,
    url: payload.url,
    domain: payload.domain,
    category: payload.category || "General",
    browser: payload.browser || "Unknown Browser",
    action: "BLOCKED",
    attemptedAt: payload.attemptedAt || new Date(),
  })) as WebsiteAccessLogInstance;
};

export const findAccessLogsByChildId = async (
  childId: string,
  page = 1,
  limit = 20,
): Promise<{ rows: IWebsiteAccessLogAttributes[]; count: number }> => {
  const offset = (Math.max(1, page) - 1) * limit;

  const { rows, count } = await WebsiteAccessLog.findAndCountAll({
    where: { childId },
    order: [["attemptedAt", "DESC"]],
    limit,
    offset,
  });

  return {
    rows: rows.map((r) => r.toJSON() as IWebsiteAccessLogAttributes),
    count,
  };
};

export const getAccessLogsCount = async (
  childId: string,
  startDate?: Date,
): Promise<number> => {
  const where: Record<string, unknown> = { childId };
  if (startDate) {
    where.attemptedAt = { [Op.gte]: startDate };
  }
  return WebsiteAccessLog.count({ where });
};

export const getTopBlockedDomains = async (
  childId: string,
  startDate?: Date,
  limit = 5,
): Promise<ITopBlockedAttempt[]> => {
  const where: Record<string, unknown> = { childId };
  if (startDate) {
    where.attemptedAt = { [Op.gte]: startDate };
  }

  const logs = await WebsiteAccessLog.findAll({
    where,
    order: [["attemptedAt", "DESC"]],
  });

  const domainMap = new Map<
    string,
    { count: number; category: string; lastAttemptedAt: Date }
  >();

  logs.forEach((log) => {
    const d = log.domain.toLowerCase();
    const existing = domainMap.get(d);
    if (existing) {
      existing.count += 1;
      if (log.attemptedAt > existing.lastAttemptedAt) {
        existing.lastAttemptedAt = log.attemptedAt;
      }
    } else {
      domainMap.set(d, {
        count: 1,
        category: log.category || "General",
        lastAttemptedAt: log.attemptedAt,
      });
    }
  });

  const sorted = Array.from(domainMap.entries())
    .map(([domain, data]) => ({
      domain,
      count: data.count,
      category: data.category,
      lastAttemptedAt: data.lastAttemptedAt.toISOString(),
    }))
    .sort((a, b) => b.count - a.count);

  return sorted.slice(0, limit);
};

export const getDailyTrends = async (
  childId: string,
  days = 7,
): Promise<IBrowsingTrendDay[]> => {
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - (days - 1));
  startDate.setHours(0, 0, 0, 0);

  const logs = await WebsiteAccessLog.findAll({
    where: {
      childId,
      attemptedAt: { [Op.gte]: startDate },
    },
    attributes: ["attemptedAt"],
  });

  const countByDate = new Map<string, number>();
  logs.forEach((log) => {
    const key = new Date(log.attemptedAt).toISOString().split("T")[0];
    countByDate.set(key, (countByDate.get(key) || 0) + 1);
  });

  const dayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const trends: IBrowsingTrendDay[] = [];

  for (let i = 0; i < days; i++) {
    const d = new Date(startDate);
    d.setDate(d.getDate() + i);
    const key = d.toISOString().split("T")[0];
    trends.push({
      date: key,
      dayName: dayNames[d.getDay()],
      count: countByDate.get(key) || 0,
    });
  }

  return trends;
};

export const getCategoryBreakdown = async (
  childId: string,
  startDate?: Date,
): Promise<ICategoryBreakdown[]> => {
  const where: Record<string, unknown> = { childId };
  if (startDate) {
    where.attemptedAt = { [Op.gte]: startDate };
  }

  const logs = await WebsiteAccessLog.findAll({
    where,
    attributes: ["category"],
  });

  const categoryMap = new Map<string, number>();
  logs.forEach((log) => {
    const cat = log.category || "General";
    categoryMap.set(cat, (categoryMap.get(cat) || 0) + 1);
  });

  const total = logs.length;
  const breakdown: ICategoryBreakdown[] = Array.from(categoryMap.entries())
    .map(([category, count]) => ({
      category,
      count,
      percentage: total > 0 ? Math.round((count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  return breakdown;
};

export const getMostActiveBrowser = async (
  childId: string,
  startDate?: Date,
): Promise<string> => {
  const where: Record<string, unknown> = { childId };
  if (startDate) {
    where.attemptedAt = { [Op.gte]: startDate };
  }

  const logs = await WebsiteAccessLog.findAll({
    where,
    attributes: ["browser"],
  });

  if (logs.length === 0) return "Google Chrome";

  const browserMap = new Map<string, number>();
  logs.forEach((log) => {
    const b = log.browser || "Unknown";
    browserMap.set(b, (browserMap.get(b) || 0) + 1);
  });

  const sorted = Array.from(browserMap.entries()).sort((a, b) => b[1] - a[1]);
  return sorted[0][0];
};

export const getPeakHour = async (
  childId: string,
  startDate?: Date,
): Promise<string> => {
  const where: Record<string, unknown> = { childId };
  if (startDate) {
    where.attemptedAt = { [Op.gte]: startDate };
  }

  const logs = await WebsiteAccessLog.findAll({
    where,
    attributes: ["attemptedAt"],
  });

  if (logs.length === 0) return "None recorded";

  const hourMap = new Array<number>(24).fill(0);
  logs.forEach((log) => {
    const hour = new Date(log.attemptedAt).getHours();
    hourMap[hour] += 1;
  });

  let maxHour = 0;
  let maxCount = -1;
  hourMap.forEach((count, hour) => {
    if (count > maxCount) {
      maxCount = count;
      maxHour = hour;
    }
  });

  const formatHour = (h: number) => {
    const period = h >= 12 ? "PM" : "AM";
    const display = h % 12 === 0 ? 12 : h % 12;
    return `${display}:00 ${period}`;
  };

  return `${formatHour(maxHour)} - ${formatHour((maxHour + 1) % 24)}`;
};

export const WebsiteRepository = {
  findBlockedWebsitesByChildId,
  findActiveBlockedDomains,
  findWebsiteByIdAndChild,
  findWebsiteByDomainAndChild,
  upsertBlockedWebsite,
  updateBlockedWebsiteById,
  setWebsiteBlockStatusByDomain,
  deleteBlockedWebsite,
  findAllCategoriesByChildId,
  findCategoryByIdAndChild,
  findCategoryByNameAndChild,
  upsertCategory,
  deleteCategoryById,
  resolveAllBlockedDomainsForChild,
  createAccessLog,
  findAccessLogsByChildId,
  getAccessLogsCount,
  getTopBlockedDomains,
  getDailyTrends,
  getCategoryBreakdown,
  getMostActiveBrowser,
  getPeakHour,
};

export default WebsiteRepository;
