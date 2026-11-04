import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { ScreenTimeService } from "./screenTime.service";

// ==================== PARENT CONTROLLERS ====================

export const getScreenTimeSummaryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ScreenTimeService.getScreenTimeSummary(parentId, childId);
    respond(res, result, 200);
  },
);

export const setScreenTimeLimitHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ScreenTimeService.setScreenTimeLimit(parentId, childId, req.body);
    respond(res, result, 200);
  },
);

export const grantBonusTimeHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ScreenTimeService.grantBonusTime(parentId, childId, req.body);
    respond(res, result, 200);
  },
);

export const getRoutinesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ScreenTimeService.getRoutines(parentId, childId);
    respond(res, result, 200);
  },
);

export const createRoutineHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ScreenTimeService.createRoutine(parentId, childId, req.body);
    respond(res, result, 201);
  },
);

export const updateRoutineHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, routineId } = req.params;

    const result = await ScreenTimeService.updateRoutine(parentId, childId, routineId, req.body);
    respond(res, result, 200);
  },
);

export const deleteRoutineHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, routineId } = req.params;

    const result = await ScreenTimeService.deleteRoutine(parentId, childId, routineId);
    respond(res, result, 200);
  },
);

export const getChildRequestsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const status = req.query.status as "PENDING" | "ACCEPTED" | "REJECTED" | undefined;

    const result = await ScreenTimeService.getChildRequests(parentId, childId, status);
    respond(res, result, 200);
  },
);

export const resolveTimeRequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId, requestId } = req.params;

    const result = await ScreenTimeService.resolveTimeRequest(parentId, childId, requestId, req.body);
    respond(res, result, 200);
  },
);

// ==================== CHILD CONTROLLERS ====================

export const submitTimeRequestHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await ScreenTimeService.submitTimeRequest(childId, req.body);
    respond(res, result, 201);
  },
);

export const syncTelemetryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await ScreenTimeService.syncTelemetry(childId, req.body);
    respond(res, result, 200);
  },
);

export const getChildStatusHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await ScreenTimeService.getChildStatus(childId);
    respond(res, result, 200);
  },
);
