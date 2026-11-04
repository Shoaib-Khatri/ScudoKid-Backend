import Boom from "@hapi/boom";
import { normalizeDomain } from "../../helpers/url";
import { detectDomainCategory } from "../../helpers/categories";
import {
  IAddBlockedWebsitePayload,
  IUpdateBlockedWebsitePayload,
  IToggleWebsiteBlockPayload,
  IRecordWebsiteAttemptPayload,
  IAddCategoryPayload,
  IToggleCategoryBlockPayload,
} from "../../interfaces/website.interface";

export const WebsiteValidator = {
  /**
   * Asserts and normalizes the payload to add/block a website.
   */
  ensureAddWebsitePayload(payload: IAddBlockedWebsitePayload | null | undefined): {
    domain: string;
    url?: string;
    title?: string;
    category: string;
    isBlocked: boolean;
  } {
    if (!payload?.domain || !payload.domain.trim()) {
      throw Boom.badRequest("Domain is required.");
    }

    const domain = normalizeDomain(payload.domain);
    if (!domain) {
      throw Boom.badRequest("A valid domain name is required (e.g. youtube.com).");
    }

    const detectedCategory = detectDomainCategory(domain);

    return {
      domain,
      url: payload.url?.trim() || undefined,
      title: payload.title?.trim() || undefined,
      category: payload.category?.trim() || detectedCategory,
      isBlocked: payload.isBlocked !== undefined ? Boolean(payload.isBlocked) : true,
    };
  },

  /**
   * Asserts and normalizes the payload to update an existing blocked website.
   */
  ensureUpdateWebsitePayload(payload: IUpdateBlockedWebsitePayload | null | undefined): {
    title?: string;
    category?: string;
    isBlocked?: boolean;
  } {
    if (!payload || typeof payload !== "object") {
      throw Boom.badRequest("Update payload is required.");
    }

    const result: { title?: string; category?: string; isBlocked?: boolean } = {};

    if (payload.title !== undefined) {
      result.title = payload.title.trim();
    }
    if (payload.category !== undefined) {
      result.category = payload.category.trim();
    }
    if (payload.isBlocked !== undefined) {
      result.isBlocked = Boolean(payload.isBlocked);
    }

    return result;
  },

  /**
   * Asserts and normalizes the toggle block payload.
   */
  ensureToggleBlockPayload(payload: IToggleWebsiteBlockPayload | null | undefined): {
    domain: string;
    isBlocked: boolean;
  } {
    if (!payload?.domain || !payload.domain.trim()) {
      throw Boom.badRequest("Domain is required.");
    }
    if (typeof payload?.isBlocked !== "boolean") {
      throw Boom.badRequest("isBlocked boolean flag is required.");
    }

    const domain = normalizeDomain(payload.domain);
    if (!domain) {
      throw Boom.badRequest("A valid domain name is required.");
    }

    return {
      domain,
      isBlocked: payload.isBlocked,
    };
  },

  /**
   * Asserts and normalizes the website access attempt payload reported by the child device.
   */
  ensureRecordAttemptPayload(payload: IRecordWebsiteAttemptPayload | null | undefined): {
    url: string;
    domain: string;
    category: string;
    browser?: string;
    attemptedAt: Date;
  } {
    if (!payload?.url || !payload.url.trim()) {
      throw Boom.badRequest("Attempted URL is required.");
    }

    const url = payload.url.trim();
    const domain = payload.domain ? normalizeDomain(payload.domain) : normalizeDomain(url);

    if (!domain) {
      throw Boom.badRequest("Could not determine domain from URL.");
    }

    const category = payload.category?.trim() || detectDomainCategory(domain);

    return {
      url,
      domain,
      category,
      browser: payload.browser?.trim() || undefined,
      attemptedAt: payload.attemptedAt ? new Date(payload.attemptedAt) : new Date(),
    };
  },

  /**
   * Asserts valid payload to add a custom category.
   */
  ensureAddCategoryPayload(payload: IAddCategoryPayload | null | undefined): {
    name: string;
    description?: string;
    isBlocked: boolean;
    domains: string[];
  } {
    if (!payload?.name || !payload.name.trim()) {
      throw Boom.badRequest("Category name is required.");
    }

    const rawDomains = Array.isArray(payload.domains) ? payload.domains : [];
    const domains = rawDomains
      .map((d) => normalizeDomain(d))
      .filter((d) => Boolean(d));

    return {
      name: payload.name.trim(),
      description: payload.description?.trim() || undefined,
      isBlocked: payload.isBlocked !== undefined ? Boolean(payload.isBlocked) : true,
      domains,
    };
  },

  /**
   * Asserts valid toggle category payload.
   */
  ensureToggleCategoryPayload(payload: IToggleCategoryBlockPayload | null | undefined): {
    name: string;
    isBlocked: boolean;
  } {
    if (!payload?.name || !payload.name.trim()) {
      throw Boom.badRequest("Category name is required.");
    }
    if (typeof payload?.isBlocked !== "boolean") {
      throw Boom.badRequest("isBlocked boolean flag is required.");
    }

    return {
      name: payload.name.trim(),
      isBlocked: payload.isBlocked,
    };
  },

  /**
   * Normalizes timeframe string to Date filter.
   */
  parseTimeframeStartDate(timeframe?: string): { startDate?: Date; periodLabel: string } {
    const tf = (timeframe || "week").toLowerCase();
    const now = new Date();

    if (tf === "today") {
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      return { startDate: today, periodLabel: "Today" };
    }
    if (tf === "week" || tf === "7days") {
      const weekAgo = new Date();
      weekAgo.setDate(weekAgo.getDate() - 7);
      return { startDate: weekAgo, periodLabel: "Past 7 Days" };
    }
    if (tf === "month" || tf === "30days") {
      const monthAgo = new Date();
      monthAgo.setDate(monthAgo.getDate() - 30);
      return { startDate: monthAgo, periodLabel: "Past 30 Days" };
    }

    return { startDate: undefined, periodLabel: "All Time" };
  },

  /**
   * Asserts valid UUID parameter
   */
  ensureId(id: string | null | undefined, name = "ID"): string {
    if (!id || !id.trim()) {
      throw Boom.badRequest(`${name} is required.`);
    }
    return id.trim();
  },
};

export default WebsiteValidator;
