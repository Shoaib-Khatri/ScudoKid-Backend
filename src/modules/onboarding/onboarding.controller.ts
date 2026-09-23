import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { OnboardingService } from "./onboarding.service";
import {
  IStep1ParentPayload,
  IStep2ChildPayload,
} from "../../interfaces/onboarding.interface";

// Step 1: Submit parent details (name, phone, country, city, relationship, image)
export const step1Parent = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;

    const payload: IStep1ParentPayload = {
      parentName: req.body.parentName,
      phoneNo: req.body.phoneNo,
      country: req.body.country,
      city: req.body.city,
      relationship: req.body.relationship,
      image: req.body.image || null,
    };

    const result = await OnboardingService.saveStep1(userId, payload);

    res.locals.data = result;
    res.locals.message = result.message;
    res.statusCode = 200;
  },
);

// Step 2: Submit child details (name, date of birth, gender, phone-no, image)
export const step2Child = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;

    const payload: IStep2ChildPayload = {
      childName: req.body.childName,
      dob: req.body.dob,
      gender: req.body.gender,
      phoneNo: req.body.phoneNo || null,
      image: req.body.image || null,
    };

    const result = await OnboardingService.saveStep2(userId, payload);

    res.locals.data = result;
    res.locals.message = result.message;
    res.statusCode = 201;
  },
);

// Get current onboarding status, step index, and existing profiles
export const getStatus = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const userId = (req as any).user?.id;
    const result = await OnboardingService.getStatus(userId);

    res.locals.data = result;
    res.locals.message = result.message;
  },
);

// Step 3: Get child pairing details, active 6-character code & QR code
export const getChildDevice = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = (req as any).user?.id;
    const { childId } = req.params;

    const result = await OnboardingService.getChildPairingDetails(
      parentId,
      childId,
    );

    res.locals.data = result;
    res.locals.message = result.isLinked
      ? "Child device is already linked."
      : "Child pairing code and QR code retrieved successfully.";
    res.statusCode = 200;
  },
);

// Step 3: Regenerate fresh 6-character pairing code & QR code (10 min expiry)
export const regenerateChildCode = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = (req as any).user?.id;
    const { childId } = req.params;

    const result = await OnboardingService.regenerateChildPairingCode(
      parentId,
      childId,
    );

    res.locals.data = result;
    res.locals.message =
      "Child pairing code and QR code regenerated successfully (valid for 10 minutes).";
    res.statusCode = 200;
  },
);
