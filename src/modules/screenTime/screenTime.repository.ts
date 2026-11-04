import { Op, WhereOptions } from "sequelize";
import {
  ScreenTimePolicy,
  ScreenTimePolicyInstance,
  ScreenTimeRoutine,
  ScreenTimeRoutineInstance,
  ScreenTimeUsage,
  ScreenTimeUsageInstance,
  ScreenTimeRequest,
  ScreenTimeRequestInstance,
} from "../../models";
import {
  IScreenTimePolicyCreationAttributes,
  IScreenTimePolicyAttributes,
  IScreenTimeRoutineCreationAttributes,
  IScreenTimeRoutineAttributes,
  IScreenTimeRequestCreationAttributes,
} from "../../interfaces/screenTime.interface";

export class ScreenTimeRepository {
  /**
   * Helper to reset bonus minutes and continue usage if dates are from previous days.
   */
  private static async handlePolicyRollover(
    policy: ScreenTimePolicyInstance,
  ): Promise<ScreenTimePolicyInstance> {
    const today = new Date().toISOString().slice(0, 10);
    let changed = false;

    if (policy.bonusGrantedDate && policy.bonusGrantedDate !== today) {
      policy.bonusMinutesToday = 0;
      policy.bonusGrantedDate = null;
      changed = true;
    }

    if (policy.continueUsageDate && policy.continueUsageDate !== today) {
      policy.allowContinueUsageToday = false;
      policy.continueUsageDate = null;
      changed = true;
    }

    if (changed) {
      await policy.save();
    }

    return policy;
  }

  // ==================== POLICIES ====================

  static async findPolicyByChildId(childId: string): Promise<ScreenTimePolicyInstance | null> {
    const policy = await ScreenTimePolicy.findOne({ where: { childId } });
    if (!policy) return null;
    return this.handlePolicyRollover(policy);
  }

  static async findOrCreatePolicy(
    childId: string,
    defaults?: Partial<IScreenTimePolicyCreationAttributes>,
  ): Promise<ScreenTimePolicyInstance> {
    const [policy] = await ScreenTimePolicy.findOrCreate({
      where: { childId },
      defaults: {
        childId,
        dailyLimitMinutes: 120, // Default 2 hours
        isEnabled: true,
        bonusMinutesToday: 0,
        allowContinueUsageToday: false,
        isPaused: false,
        ...defaults,
      },
    });

    return this.handlePolicyRollover(policy);
  }

  static async updatePolicy(
    childId: string,
    updates: Partial<IScreenTimePolicyAttributes>,
  ): Promise<ScreenTimePolicyInstance> {
    const policy = await this.findOrCreatePolicy(childId);
    await policy.update(updates);
    return policy;
  }

  // ==================== ROUTINES ====================

  static async findRoutinesByChildId(childId: string): Promise<ScreenTimeRoutineInstance[]> {
    return ScreenTimeRoutine.findAll({
      where: { childId },
      order: [["startTime", "ASC"]],
    });
  }

  static async findRoutineById(routineId: string): Promise<ScreenTimeRoutineInstance | null> {
    return ScreenTimeRoutine.findByPk(routineId);
  }

  static async createRoutine(
    data: IScreenTimeRoutineCreationAttributes,
  ): Promise<ScreenTimeRoutineInstance> {
    return ScreenTimeRoutine.create(data);
  }

  static async updateRoutine(
    routineId: string,
    updates: Partial<IScreenTimeRoutineAttributes>,
  ): Promise<ScreenTimeRoutineInstance | null> {
    const routine = await ScreenTimeRoutine.findByPk(routineId);
    if (!routine) return null;
    return routine.update(updates);
  }

  static async deleteRoutine(routineId: string): Promise<boolean> {
    const count = await ScreenTimeRoutine.destroy({ where: { id: routineId } });
    return count > 0;
  }

  // ==================== DAILY USAGE / TELEMETRY ====================

  static async findDailyUsage(
    childId: string,
    date: string,
  ): Promise<ScreenTimeUsageInstance | null> {
    return ScreenTimeUsage.findOne({ where: { childId, date } });
  }

  static async upsertDailyUsage(
    childId: string,
    date: string,
    screenTimeSeconds: number,
    unlockCount?: number,
  ): Promise<ScreenTimeUsageInstance> {
    const existing = await ScreenTimeUsage.findOne({ where: { childId, date } });

    if (existing) {
      const newSeconds = Math.max(existing.screenTimeSeconds, screenTimeSeconds);
      const newUnlocks =
        unlockCount !== undefined
          ? Math.max(existing.unlockCount, unlockCount)
          : existing.unlockCount;

      return existing.update({
        screenTimeSeconds: newSeconds,
        unlockCount: newUnlocks,
        lastReportedAt: new Date(),
      });
    }

    return ScreenTimeUsage.create({
      childId,
      date,
      screenTimeSeconds,
      unlockCount: unlockCount ?? 0,
      lastReportedAt: new Date(),
    } as any);
  }

  static async getUsageHistory(
    childId: string,
    startDate: string,
    endDate: string,
  ): Promise<ScreenTimeUsageInstance[]> {
    return ScreenTimeUsage.findAll({
      where: {
        childId,
        date: {
          [Op.between]: [startDate, endDate],
        },
      },
      order: [["date", "ASC"]],
    });
  }

  // ==================== TIME REQUESTS ====================

  static async createTimeRequest(
    data: IScreenTimeRequestCreationAttributes,
  ): Promise<ScreenTimeRequestInstance> {
    return ScreenTimeRequest.create(data);
  }

  static async findRequestById(requestId: string): Promise<ScreenTimeRequestInstance | null> {
    return ScreenTimeRequest.findByPk(requestId);
  }

  static async findRequestsByChildId(
    childId: string,
    options?: { status?: "PENDING" | "ACCEPTED" | "REJECTED"; limit?: number },
  ): Promise<ScreenTimeRequestInstance[]> {
    const where: WhereOptions = { childId };
    if (options?.status) {
      (where as any).status = options.status;
    }

    return ScreenTimeRequest.findAll({
      where,
      order: [["createdAt", "DESC"]],
      limit: options?.limit ?? 50,
    });
  }

  static async countPendingRequests(childId: string): Promise<number> {
    return ScreenTimeRequest.count({
      where: {
        childId,
        status: "PENDING",
      },
    });
  }
}
