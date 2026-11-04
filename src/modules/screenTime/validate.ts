import Boom from "@hapi/boom";
import {
  ISetScreenTimeLimitPayload,
  IGrantBonusTimePayload,
  ICreateRoutinePayload,
  IUpdateRoutinePayload,
  ICreateTimeRequestPayload,
  IResolveTimeRequestPayload,
  ISyncScreenTimeTelemetryPayload,
} from "../../interfaces/screenTime.interface";

const TIME_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;
const VALID_DAYS = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];

export const ScreenTimeValidator = {
  ensureChildId(childId: string | null | undefined): string {
    if (!childId || !childId.trim()) {
      throw Boom.badRequest("Child ID is required.");
    }
    return childId.trim();
  },

  ensureSetLimitPayload(payload: ISetScreenTimeLimitPayload | null | undefined): {
    dailyLimitMinutes: number;
    weekendLimitMinutes?: number | null;
    isEnabled: boolean;
  } {
    if (!payload || payload.dailyLimitMinutes === undefined) {
      throw Boom.badRequest("dailyLimitMinutes is required.");
    }
    if (typeof payload.dailyLimitMinutes !== "number" || payload.dailyLimitMinutes < 0 || payload.dailyLimitMinutes > 1440) {
      throw Boom.badRequest("dailyLimitMinutes must be a number between 0 and 1440.");
    }

    let weekendLimitMinutes: number | null = null;
    if (payload.weekendLimitMinutes !== undefined && payload.weekendLimitMinutes !== null) {
      if (typeof payload.weekendLimitMinutes !== "number" || payload.weekendLimitMinutes < 0 || payload.weekendLimitMinutes > 1440) {
        throw Boom.badRequest("weekendLimitMinutes must be a number between 0 and 1440.");
      }
      weekendLimitMinutes = payload.weekendLimitMinutes;
    }

    return {
      dailyLimitMinutes: Math.floor(payload.dailyLimitMinutes),
      weekendLimitMinutes,
      isEnabled: payload.isEnabled !== undefined ? Boolean(payload.isEnabled) : true,
    };
  },

  ensureGrantBonusTimePayload(payload: IGrantBonusTimePayload | null | undefined): {
    minutes?: number;
    allowContinueUsage?: boolean;
  } {
    if (!payload) {
      throw Boom.badRequest("Payload is required.");
    }

    if (payload.minutes === undefined && payload.allowContinueUsage === undefined) {
      throw Boom.badRequest("Either 'minutes' or 'allowContinueUsage' must be provided.");
    }

    let minutes: number | undefined;
    if (payload.minutes !== undefined) {
      if (typeof payload.minutes !== "number" || payload.minutes <= 0 || payload.minutes > 720) {
        throw Boom.badRequest("Bonus minutes must be between 1 and 720.");
      }
      minutes = Math.floor(payload.minutes);
    }

    return {
      minutes,
      allowContinueUsage: payload.allowContinueUsage !== undefined ? Boolean(payload.allowContinueUsage) : undefined,
    };
  },

  ensureCreateRoutinePayload(payload: ICreateRoutinePayload | null | undefined): {
    name: string;
    startTime: string;
    endTime: string;
    daysOfWeek: string[];
    isEnabled: boolean;
    action: string;
  } {
    if (!payload) {
      throw Boom.badRequest("Payload is required.");
    }

    if (!payload.name || !payload.name.trim()) {
      throw Boom.badRequest("Routine name is required.");
    }

    if (!payload.startTime || !TIME_REGEX.test(payload.startTime.trim())) {
      throw Boom.badRequest("startTime must be in HH:mm format (e.g. 21:00).");
    }

    if (!payload.endTime || !TIME_REGEX.test(payload.endTime.trim())) {
      throw Boom.badRequest("endTime must be in HH:mm format (e.g. 07:00).");
    }

    if (!Array.isArray(payload.daysOfWeek) || payload.daysOfWeek.length === 0) {
      throw Boom.badRequest("daysOfWeek must be a non-empty array of valid day codes (e.g. ['MON', 'TUE']).");
    }

    const invalidDays = payload.daysOfWeek.filter((d) => !VALID_DAYS.includes(d?.toUpperCase()));
    if (invalidDays.length > 0) {
      throw Boom.badRequest(`Invalid day(s): ${invalidDays.join(", ")}. Allowed: ${VALID_DAYS.join(", ")}`);
    }

    return {
      name: payload.name.trim(),
      startTime: payload.startTime.trim(),
      endTime: payload.endTime.trim(),
      daysOfWeek: Array.from(new Set(payload.daysOfWeek.map((d) => d.toUpperCase()))),
      isEnabled: payload.isEnabled !== undefined ? Boolean(payload.isEnabled) : true,
      action: payload.action?.trim() || "LOCK_DEVICE",
    };
  },

  ensureUpdateRoutinePayload(payload: IUpdateRoutinePayload | null | undefined): {
    name?: string;
    startTime?: string;
    endTime?: string;
    daysOfWeek?: string[];
    isEnabled?: boolean;
    action?: string;
  } {
    if (!payload) {
      throw Boom.badRequest("Payload is required.");
    }

    const result: {
      name?: string;
      startTime?: string;
      endTime?: string;
      daysOfWeek?: string[];
      isEnabled?: boolean;
      action?: string;
    } = {};

    if (payload.name !== undefined) {
      if (!payload.name.trim()) {
        throw Boom.badRequest("Routine name cannot be empty.");
      }
      result.name = payload.name.trim();
    }

    if (payload.startTime !== undefined) {
      if (!TIME_REGEX.test(payload.startTime.trim())) {
        throw Boom.badRequest("startTime must be in HH:mm format (e.g. 21:00).");
      }
      result.startTime = payload.startTime.trim();
    }

    if (payload.endTime !== undefined) {
      if (!TIME_REGEX.test(payload.endTime.trim())) {
        throw Boom.badRequest("endTime must be in HH:mm format (e.g. 07:00).");
      }
      result.endTime = payload.endTime.trim();
    }

    if (payload.daysOfWeek !== undefined) {
      if (!Array.isArray(payload.daysOfWeek) || payload.daysOfWeek.length === 0) {
        throw Boom.badRequest("daysOfWeek must be a non-empty array.");
      }
      const invalidDays = payload.daysOfWeek.filter((d) => !VALID_DAYS.includes(d?.toUpperCase()));
      if (invalidDays.length > 0) {
        throw Boom.badRequest(`Invalid day(s): ${invalidDays.join(", ")}. Allowed: ${VALID_DAYS.join(", ")}`);
      }
      result.daysOfWeek = Array.from(new Set(payload.daysOfWeek.map((d) => d.toUpperCase())));
    }

    if (payload.isEnabled !== undefined) {
      result.isEnabled = Boolean(payload.isEnabled);
    }

    if (payload.action !== undefined) {
      result.action = payload.action.trim();
    }

    return result;
  },

  ensureCreateTimeRequestPayload(payload: ICreateTimeRequestPayload | null | undefined): {
    requestedMinutes: number;
    reason?: string;
  } {
    if (!payload || payload.requestedMinutes === undefined) {
      throw Boom.badRequest("requestedMinutes is required.");
    }

    if (typeof payload.requestedMinutes !== "number" || payload.requestedMinutes <= 0 || payload.requestedMinutes > 360) {
      throw Boom.badRequest("requestedMinutes must be a number between 1 and 360.");
    }

    return {
      requestedMinutes: Math.floor(payload.requestedMinutes),
      reason: payload.reason?.trim() || undefined,
    };
  },

  ensureResolveTimeRequestPayload(payload: IResolveTimeRequestPayload | null | undefined): {
    status: "ACCEPTED" | "REJECTED";
    grantedMinutes?: number;
    responseNote?: string;
  } {
    if (!payload || !payload.status) {
      throw Boom.badRequest("status is required ('ACCEPTED' or 'REJECTED').");
    }

    if (!["ACCEPTED", "REJECTED"].includes(payload.status)) {
      throw Boom.badRequest("status must be either 'ACCEPTED' or 'REJECTED'.");
    }

    let grantedMinutes: number | undefined;
    if (payload.grantedMinutes !== undefined) {
      if (typeof payload.grantedMinutes !== "number" || payload.grantedMinutes <= 0 || payload.grantedMinutes > 360) {
        throw Boom.badRequest("grantedMinutes must be between 1 and 360.");
      }
      grantedMinutes = Math.floor(payload.grantedMinutes);
    }

    return {
      status: payload.status,
      grantedMinutes,
      responseNote: payload.responseNote?.trim() || undefined,
    };
  },

  ensureSyncTelemetryPayload(payload: ISyncScreenTimeTelemetryPayload | null | undefined): {
    screenTimeSeconds: number;
    unlockCount: number;
    date: string;
  } {
    if (!payload || payload.screenTimeSeconds === undefined) {
      throw Boom.badRequest("screenTimeSeconds is required.");
    }

    if (typeof payload.screenTimeSeconds !== "number" || payload.screenTimeSeconds < 0) {
      throw Boom.badRequest("screenTimeSeconds must be a non-negative integer.");
    }

    const unlockCount = typeof payload.unlockCount === "number" && payload.unlockCount >= 0
      ? Math.floor(payload.unlockCount)
      : 0;

    const todayStr = new Date().toISOString().slice(0, 10);
    const date = payload.date && /^\d{4}-\d{2}-\d{2}$/.test(payload.date) ? payload.date : todayStr;

    return {
      screenTimeSeconds: Math.floor(payload.screenTimeSeconds),
      unlockCount,
      date,
    };
  },
};

