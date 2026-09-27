import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { ChildService } from "./child.service";
import { IDeviceProfileUploadPayload } from "../../interfaces/device.interface";

/**
 * Parent (or admin) retrieves every child info with attached device profiles,
 * battery telemetry, and monitoring capabilities.
 */
export const getAllChildrenHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const userRole = req.user?.role;

    const result = await ChildService.getAllChildren(parentId, userRole);

    respond(res, result);
  },
);

/**
 * Parent retrieves complete info for a specific child.
 */
export const getChildByIdHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ChildService.getChildById(parentId, childId);

    respond(res, result);
  },
);

/**
 * Child device uploads its current profile + permission snapshot.
 */
export const uploadDeviceProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const payload: IDeviceProfileUploadPayload = {
      purpose: req.body.purpose,
      os: req.body.os,
      osVersion: req.body.osVersion,
      sdkVersion: req.body.sdkVersion,
      buildId: req.body.buildId,
      manufacturer: req.body.manufacturer,
      model: req.body.model,
      hashedDeviceId: req.body.hashedDeviceId,
      totalRam: req.body.totalRam,
      totalStorage: req.body.totalStorage,
      freeStorage: req.body.freeStorage,
      screenResolution: req.body.screenResolution,
      batteryLevel: req.body.batteryLevel,
      isCharging: req.body.isCharging,
      isRooted: req.body.isRooted,
      isEmulator: req.body.isEmulator,
      lockScreenEnabled: req.body.lockScreenEnabled,
      adbEnabled: req.body.adbEnabled,
      timezone: req.body.timezone,
      language: req.body.language,
      carrier: req.body.carrier,
      uptimeSeconds: req.body.uptimeSeconds,
      lastBootTime: req.body.lastBootTime,
      permissions: req.body.permissions,
    };

    const result = await ChildService.uploadDeviceProfile(childId, payload);

    respond(res, result, 201);
  },
);

/**
 * Parent reads a child's device profile, permissions, and monitoring status.
 */
export const getChildDeviceProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ChildService.getChildDeviceProfile(parentId, childId);

    respond(res, result);
  },
);
