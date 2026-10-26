import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { ChildService } from "./child.service";

export const getAllChildrenHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const userRole = req.user?.role;

    const result = await ChildService.getAllChildren(parentId, userRole);

    respond(res, result);
  },
);

export const getChildByIdHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ChildService.getChildById(parentId, childId);

    respond(res, result);
  },
);

export const lockChildDeviceHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const { isLocked, reason } = req.body;

    const result = await ChildService.lockChildDevice(parentId, childId, isLocked, reason);

    respond(res, result, 200);
  },
);

// Child device retrieves its own active enforcement policies (remote lock + blocked apps) - Child JWT
export const getChildPoliciesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const childId = req.child!.childId;

    const result = await ChildService.getChildPolicies(childId);

    respond(res, result, 200);
  },
);

// Parent retrieves active enforcement policies for a specific linked child - Parent JWT
export const getChildPoliciesByParentHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await ChildService.getChildPoliciesByParent(parentId, childId);

    respond(res, result, 200);
  },
);
