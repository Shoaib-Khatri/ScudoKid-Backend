import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { DeviceService } from "./device.service";
import { IDeviceProfileUploadPayload } from "../../interfaces/device.interface";

export const uploadDeviceProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;

    const payload: IDeviceProfileUploadPayload = {
      purpose: req.body.purpose,
      os: req.body.os,
      osVersion: req.body.osVersion,
      sdkVersion: req.body.sdkVersion,
      manufacturer: req.body.manufacturer,
      model: req.body.model,
      totalRam: req.body.totalRam,
      totalStorage: req.body.totalStorage,
      freeStorage: req.body.freeStorage,
      batteryLevel: req.body.batteryLevel,
      isCharging: req.body.isCharging,
      powerSource: req.body.powerSource,
      screenOn: req.body.screenOn,
      availableRam: req.body.availableRam,
      networkType: req.body.networkType,
      networkStrength: req.body.networkStrength,
      wifiSsid: req.body.wifiSsid,
      isVpnActive: req.body.isVpnActive,
      isGpsEnabled: req.body.isGpsEnabled,
      latitude: req.body.latitude,
      longitude: req.body.longitude,
      accuracy: req.body.accuracy,
      rawPayload: req.body.rawPayload,
      isRooted: req.body.isRooted,
      isEmulator: req.body.isEmulator,
      lockScreenEnabled: req.body.lockScreenEnabled,
      adbEnabled: req.body.adbEnabled,
      timezone: req.body.timezone,
      language: req.body.language,
      carrier: req.body.carrier,
      simState: req.body.simState,
      airplaneModeOn: req.body.airplaneModeOn,
      permissions: req.body.permissions,
      isOnline: req.body.isOnline,
    };

    const result = await DeviceService.uploadDeviceProfile(childId, payload, parentId);

    respond(res, result, 201);
  },
);

export const updateDeviceOnlineStatusHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;

    const result = await DeviceService.updateDeviceOnlineStatus(childId, parentId, {
      isOnline: Boolean(req.body.isOnline),
      networkType: req.body.networkType,
      wifiSsid: req.body.wifiSsid,
    });

    respond(res, result, 200);
  },
);

export const updateDeviceBatteryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;

    const result = await DeviceService.updateDeviceBattery(childId, parentId, {
      batteryLevel: req.body.batteryLevel,
      isCharging: req.body.isCharging,
      powerSource: req.body.powerSource,
    });

    respond(res, result, 200);
  },
);

export const getDeviceProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await DeviceService.getDeviceProfile(childId);

    respond(res, result);
  },
);

export const uploadDevicePermissionsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const parentId = req.child!.parentId;
    const permissions = req.body.permissions;

    const result = await DeviceService.uploadDevicePermissions(childId, parentId, permissions);

    respond(res, result, 200);
  },
);

export const getDevicePermissionsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await DeviceService.getDevicePermissions(childId);

    respond(res, result);
  },
);

export const getChildDeviceProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await DeviceService.getChildDeviceProfile(parentId, childId);

    respond(res, result);
  },
);

export const getChildPermissionsHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await DeviceService.getChildPermissions(parentId, childId);

    respond(res, result);
  },
);

export const updateFcmTokenHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;
    const { fcmToken } = req.body;

    const result = await DeviceService.updateFcmToken(childId, fcmToken);

    respond(res, result, 200);
  },
);
