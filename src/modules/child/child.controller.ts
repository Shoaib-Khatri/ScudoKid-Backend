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
