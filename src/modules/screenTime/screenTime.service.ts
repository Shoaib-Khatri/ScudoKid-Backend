import Boom from "@hapi/boom";
import { SOCKET_EVENTS } from "../../constant/socket";
import { emitToUser } from "../../socket";
import { FirebaseService } from "../../services/firebase.service";
import { Child } from "../../models/Child";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { ScreenTimeRepository } from "./screenTime.repository";
import { NotificationService } from "../notification/notification.service";
import { ScreenTimeValidator } from "./validate";
import {
  ISetScreenTimeLimitPayload,
  IGrantBonusTimePayload,
  ICreateRoutinePayload,
  IUpdateRoutinePayload,
  ICreateTimeRequestPayload,
  IResolveTimeRequestPayload,
  ISyncScreenTimeTelemetryPayload,
  IScreenTimeSummary,
  IScreenTimeRoutineAttributes,
  IScreenTimeRequestAttributes,
  IScreenTimeRoutinesListResponse,
  IScreenTimeRequestsListResponse,
  IScreenTimeTelemetryResponse,
} from "../../interfaces/screenTime.interface";

const getDayCode = (date: Date = new Date()): string => {
  const days = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
  return days[date.getDay()];
};

const getCurrentHHmm = (date: Date = new Date()): string => {
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  return `${hours}:${minutes}`;
};

const isCurrentTimeInRoutine = (
  startTime: string,
  endTime: string,
  currentHHmm: string,
): boolean => {
  if (startTime <= endTime) {
    return currentHHmm >= startTime && currentHHmm < endTime;
  }
  // Crosses midnight, e.g. 21:00 to 07:00
  return currentHHmm >= startTime || currentHHmm < endTime;
};

export class ScreenTimeService {
  /**
   * Calculates comprehensive screen time summary for a child for today.
   */
  static async calculateSummary(childId: string): Promise<IScreenTimeSummary> {
    const policy = await ScreenTimeRepository.findOrCreatePolicy(childId);
    const now = new Date();
    const todayStr = now.toISOString().slice(0, 10);
    const dayCode = getDayCode(now);
    const isWeekend = dayCode === "SAT" || dayCode === "SUN";

    // Daily limit vs weekend limit
    let dailyLimitMinutes = policy.dailyLimitMinutes;
    if (
      isWeekend &&
      policy.weekendLimitMinutes !== null &&
      policy.weekendLimitMinutes !== undefined
    ) {
      dailyLimitMinutes = policy.weekendLimitMinutes;
    }

    const bonusMinutesToday = policy.bonusMinutesToday || 0;
    const allowedMinutesToday = dailyLimitMinutes + bonusMinutesToday;

    const usage = await ScreenTimeRepository.findDailyUsage(childId, todayStr);
    const screenTimeSeconds = usage?.screenTimeSeconds || 0;
    const usedMinutesToday = Math.floor(screenTimeSeconds / 60);
    const remainingMinutesToday = Math.max(0, allowedMinutesToday - usedMinutesToday);
    const unlockCountToday = usage?.unlockCount || 0;

    const isLimitExceeded =
      policy.isEnabled &&
      !policy.allowContinueUsageToday &&
      usedMinutesToday >= allowedMinutesToday;

    // Check routines
    const currentHHmm = getCurrentHHmm(now);
    const allRoutines = await ScreenTimeRepository.findRoutinesByChildId(childId);
    const activeRoutines = allRoutines
      .filter((r) => r.isEnabled && r.daysOfWeek.includes(dayCode))
      .filter((r) => isCurrentTimeInRoutine(r.startTime, r.endTime, currentHHmm))
      .map((r) => r.toJSON() as IScreenTimeRoutineAttributes);

    const isRoutineLocked = activeRoutines.length > 0;
    const isLockedDueToScreenTime = (isLimitExceeded || isRoutineLocked) && !policy.isPaused;

    const pendingRequestsCount = await ScreenTimeRepository.countPendingRequests(childId);

    return {
      childId,
      date: todayStr,
      dailyLimitMinutes,
      allowedMinutesToday,
      bonusMinutesToday,
      screenTimeSeconds,
      usedMinutesToday,
      remainingMinutesToday,
      unlockCountToday,
      isLimitExceeded,
      allowContinueUsageToday: policy.allowContinueUsageToday,
      isLockedDueToScreenTime,
      isPolicyEnabled: policy.isEnabled,
      activeRoutines,
      pendingRequestsCount,
      message: "Screen time summary calculated successfully.",
    };
  }

  // ==================== PARENT ACTIONS ====================

  /**
   * Retrieves screen time summary for a child (Parent authorized).
   */
  static async getScreenTimeSummary(
    parentId: string,
    childId: string,
  ): Promise<IScreenTimeSummary> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    return this.calculateSummary(childId);
  }

  /**
   * Sets daily/weekend screen time limits.
   */
  static async setScreenTimeLimit(
    parentId: string,
    childId: string,
    rawPayload: ISetScreenTimeLimitPayload,
  ): Promise<{ summary: IScreenTimeSummary; message: string }> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const validated = ScreenTimeValidator.ensureSetLimitPayload(rawPayload);

    await ScreenTimeRepository.updatePolicy(childId, {
      dailyLimitMinutes: validated.dailyLimitMinutes,
      weekendLimitMinutes: validated.weekendLimitMinutes,
      isEnabled: validated.isEnabled,
    });

    const summary = await this.calculateSummary(childId);

    // Notify child device
    await FirebaseService.sendDataPushToChild(childId, SOCKET_EVENTS.SCREEN_TIME_LIMIT_UPDATED, {
      dailyLimitMinutes: validated.dailyLimitMinutes,
      weekendLimitMinutes: validated.weekendLimitMinutes,
      isEnabled: validated.isEnabled,
      summary,
    });

    return {
      summary,
      message: "Screen time limits updated successfully.",
    };
  }

  /**
   * Grants bonus minutes or allows continue usage for the rest of today.
   */
  static async grantBonusTime(
    parentId: string,
    childId: string,
    rawPayload: IGrantBonusTimePayload,
  ): Promise<{ summary: IScreenTimeSummary; message: string }> {
    const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const validated = ScreenTimeValidator.ensureGrantBonusTimePayload(rawPayload);
    const todayStr = new Date().toISOString().slice(0, 10);

    const policy = await ScreenTimeRepository.findOrCreatePolicy(childId);
    let message = "Bonus screen time granted.";

    if (validated.allowContinueUsage !== undefined) {
      await policy.update({
        allowContinueUsageToday: validated.allowContinueUsage,
        continueUsageDate: validated.allowContinueUsage ? todayStr : null,
      });

      if (validated.allowContinueUsage) {
        message = "Continued device usage allowed for today.";
        await FirebaseService.sendNotificationToChild(
          childId,
          "Continue Usage Allowed",
          "Your parent has allowed you to continue using your device today without limits!",
          "CONTINUE_USAGE_ALLOWED",
          { childId },
        );
      }
    }

    if (validated.minutes !== undefined) {
      const currentBonus = policy.bonusGrantedDate === todayStr ? policy.bonusMinutesToday : 0;
      const newBonus = currentBonus + validated.minutes;

      await policy.update({
        bonusMinutesToday: newBonus,
        bonusGrantedDate: todayStr,
      });

      message = `Granted +${validated.minutes} minutes of bonus screen time.`;

      await FirebaseService.sendNotificationToChild(
        childId,
        "Extra Screen Time Granted!",
        `Your parent granted you +${validated.minutes} minutes of extra screen time.`,
        "SCREEN_TIME_BONUS_GRANTED",
        {
          bonusMinutesGranted: validated.minutes,
          totalBonusToday: newBonus,
        },
      );
    }

    const summary = await this.calculateSummary(childId);

    // Send silent data sync to refresh UI instantly
    await FirebaseService.sendDataPushToChild(childId, SOCKET_EVENTS.SCREEN_TIME_BONUS_GRANTED, {
      summary,
      childName: child.name,
    });

    return {
      summary,
      message,
    };
  }

  // ==================== ROUTINES ====================

  static async getRoutines(
    parentId: string,
    childId: string,
  ): Promise<IScreenTimeRoutinesListResponse> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const routines = await ScreenTimeRepository.findRoutinesByChildId(childId);
    return {
      routines: routines.map((r) => r.toJSON() as IScreenTimeRoutineAttributes),
      message: "Screen time routines retrieved successfully.",
    };
  }

  static async createRoutine(
    parentId: string,
    childId: string,
    rawPayload: ICreateRoutinePayload,
  ): Promise<IScreenTimeRoutineAttributes> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const validated = ScreenTimeValidator.ensureCreateRoutinePayload(rawPayload);

    const routine = await ScreenTimeRepository.createRoutine({
      childId,
      name: validated.name,
      startTime: validated.startTime,
      endTime: validated.endTime,
      daysOfWeek: validated.daysOfWeek,
      isEnabled: validated.isEnabled,
      action: validated.action,
    });

    const routineData: IScreenTimeRoutineAttributes = {
      ...(routine.toJSON() as IScreenTimeRoutineAttributes),
      message: "Screen time routine created successfully.",
    };

    // Notify child device
    await FirebaseService.sendDataPushToChild(childId, SOCKET_EVENTS.SCREEN_TIME_ROUTINE_UPDATED, {
      action: "CREATED",
      routine: routineData,
    });

    return routineData;
  }

  static async updateRoutine(
    parentId: string,
    childId: string,
    routineId: string,
    rawPayload: IUpdateRoutinePayload,
  ): Promise<IScreenTimeRoutineAttributes> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const validated = ScreenTimeValidator.ensureUpdateRoutinePayload(rawPayload);

    const existing = await ScreenTimeRepository.findRoutineById(routineId);
    if (!existing || existing.childId !== childId) {
      throw Boom.notFound("Screen time routine not found.");
    }

    const updated = await ScreenTimeRepository.updateRoutine(routineId, validated);
    const routineData: IScreenTimeRoutineAttributes = {
      ...(updated!.toJSON() as IScreenTimeRoutineAttributes),
      message: "Screen time routine updated successfully.",
    };

    // Notify child device
    await FirebaseService.sendDataPushToChild(childId, SOCKET_EVENTS.SCREEN_TIME_ROUTINE_UPDATED, {
      action: "UPDATED",
      routine: routineData,
    });

    return routineData;
  }

  static async deleteRoutine(
    parentId: string,
    childId: string,
    routineId: string,
  ): Promise<{ message: string }> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const existing = await ScreenTimeRepository.findRoutineById(routineId);
    if (!existing || existing.childId !== childId) {
      throw Boom.notFound("Screen time routine not found.");
    }

    await ScreenTimeRepository.deleteRoutine(routineId);

    // Notify child device
    await FirebaseService.sendDataPushToChild(childId, SOCKET_EVENTS.SCREEN_TIME_ROUTINE_DELETED, {
      routineId,
    });

    return { message: "Routine deleted successfully." };
  }

  // ==================== TIME REQUESTS ====================

  /**
   * Child device submits a request for extra screen time.
   */
  static async submitTimeRequest(
    childId: string,
    rawPayload: ICreateTimeRequestPayload,
  ): Promise<IScreenTimeRequestAttributes> {
    const validated = ScreenTimeValidator.ensureCreateTimeRequestPayload(rawPayload);
    const child = await Child.findByPk(childId);
    if (!child) {
      throw Boom.notFound("Child not found.");
    }

    const request = await ScreenTimeRepository.createTimeRequest({
      childId,
      requestedMinutes: validated.requestedMinutes,
      reason: validated.reason,
      status: "PENDING",
    });

    const requestData: IScreenTimeRequestAttributes = {
      ...(request.toJSON() as IScreenTimeRequestAttributes),
      message: "Screen time request submitted successfully.",
    };

    // Real-time alert to Parent room
    emitToUser(child.parentId, SOCKET_EVENTS.SCREEN_TIME_REQUEST_CREATED, {
      request: requestData,
      child: {
        id: child.id,
        name: child.name,
      },
      timestamp: new Date().toISOString(),
    });

    NotificationService.dispatchNotification({
      parentId: child.parentId,
      childId: child.id,
      type: "SCREEN_TIME_REQUEST",
      title: "Screen Time Extension Request",
      message: `${child.name} requested ${validated.requestedMinutes} more minutes of screen time${validated.reason ? `: "${validated.reason}"` : "."}`,
      severity: "info",
      data: {
        requestId: requestData.id,
        requestedMinutes: validated.requestedMinutes,
        reason: validated.reason,
      },
    }).catch(() => {});

    return requestData;
  }

  /**
   * Parent views requests made by child.
   */
  static async getChildRequests(
    parentId: string,
    childId: string,
    status?: "PENDING" | "ACCEPTED" | "REJECTED",
  ): Promise<IScreenTimeRequestsListResponse> {
    await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const requests = await ScreenTimeRepository.findRequestsByChildId(childId, { status });
    return {
      requests: requests.map((r) => r.toJSON() as IScreenTimeRequestAttributes),
      message: "Screen time requests retrieved successfully.",
    };
  }

  /**
   * Parent accepts or rejects a screen time request.
   */
  static async resolveTimeRequest(
    parentId: string,
    childId: string,
    requestId: string,
    rawPayload: IResolveTimeRequestPayload,
  ): Promise<{
    request: IScreenTimeRequestAttributes;
    summary: IScreenTimeSummary;
    message: string;
  }> {
    const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
    const validated = ScreenTimeValidator.ensureResolveTimeRequestPayload(rawPayload);

    const request = await ScreenTimeRepository.findRequestById(requestId);
    if (!request || request.childId !== childId) {
      throw Boom.notFound("Screen time request not found.");
    }

    if (request.status !== "PENDING") {
      throw Boom.badRequest(`Request has already been ${request.status.toLowerCase()}.`);
    }

    const respondedAt = new Date();
    const todayStr = respondedAt.toISOString().slice(0, 10);

    if (validated.status === "ACCEPTED") {
      const minutesToGrant = validated.grantedMinutes || request.requestedMinutes;

      await request.update({
        status: "ACCEPTED",
        grantedMinutes: minutesToGrant,
        responseNote: validated.responseNote,
        respondedAt,
      });

      // Grant bonus time immediately
      const policy = await ScreenTimeRepository.findOrCreatePolicy(childId);
      const currentBonus = policy.bonusGrantedDate === todayStr ? policy.bonusMinutesToday : 0;
      const newBonus = currentBonus + minutesToGrant;

      await policy.update({
        bonusMinutesToday: newBonus,
        bonusGrantedDate: todayStr,
      });

      const summary = await this.calculateSummary(childId);

      // Notify child device with visible notification & instant unlock signal
      await FirebaseService.sendNotificationToChild(
        childId,
        "Request Approved! 🎉",
        `Your request for extra time was approved (+${minutesToGrant} mins).`,
        "SCREEN_TIME_REQUEST_APPROVED",
        {
          requestId,
          grantedMinutes: minutesToGrant,
          responseNote: validated.responseNote,
          summary,
        },
      );

      return {
        request: request.toJSON() as IScreenTimeRequestAttributes,
        summary,
        message: `Request approved and ${minutesToGrant} bonus minutes granted to ${child.name}.`,
      };
    } else {
      await request.update({
        status: "REJECTED",
        responseNote: validated.responseNote,
        respondedAt,
      });

      const summary = await this.calculateSummary(childId);

      // Notify child device
      await FirebaseService.sendNotificationToChild(
        childId,
        "Request Declined",
        validated.responseNote || "Your parent declined your extra screen time request.",
        "SCREEN_TIME_REQUEST_REJECTED",
        {
          requestId,
          responseNote: validated.responseNote,
        },
      );

      return {
        request: request.toJSON() as IScreenTimeRequestAttributes,
        summary,
        message: `Request rejected for ${child.name}.`,
      };
    }
  }

  // ==================== DEVICE TELEMETRY & STATUS ====================

  /**
   * Child device periodically syncs daily screen time seconds and unlock count.
   */
  static async syncTelemetry(
    childId: string,
    rawPayload: ISyncScreenTimeTelemetryPayload,
  ): Promise<IScreenTimeTelemetryResponse> {
    const validated = ScreenTimeValidator.ensureSyncTelemetryPayload(rawPayload);

    await ScreenTimeRepository.upsertDailyUsage(
      childId,
      validated.date,
      validated.screenTimeSeconds,
      validated.unlockCount,
    );

    const summary = await this.calculateSummary(childId);

    // Notify parent dashboard in real-time
    const child = await Child.findByPk(childId);
    if (child) {
      emitToUser(child.parentId, SOCKET_EVENTS.SCREEN_TIME_TELEMETRY_SYNCED, {
        childId,
        childName: child.name,
        screenTimeSeconds: validated.screenTimeSeconds,
        usedMinutesToday: summary.usedMinutesToday,
        remainingMinutesToday: summary.remainingMinutesToday,
        unlockCountToday: summary.unlockCountToday,
        isLimitExceeded: summary.isLimitExceeded,
        isLockedDueToScreenTime: summary.isLockedDueToScreenTime,
        date: validated.date,
        timestamp: new Date().toISOString(),
      });
    }

    return {
      summary,
      message: "Screen time telemetry synced successfully.",
    };
  }

  /**
   * Child device checks its own screen time status.
   */
  static async getChildStatus(childId: string): Promise<IScreenTimeSummary> {
    return this.calculateSummary(childId);
  }
}
