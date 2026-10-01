import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { ParentService } from "./parent.service";

/**
 * Handler for parent to retrieve their complete profile details, account status,
 * role, and registered children with live device telemetry.
 */
export const getParentProfileHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const result = await ParentService.getParentDetails(parentId);

    respond(res, result);
  },
);

export const ParentController = {
  getParentProfileHandler,
};

export default ParentController;
