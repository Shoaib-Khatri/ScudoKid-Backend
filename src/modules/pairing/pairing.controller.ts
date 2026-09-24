import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { PairingService } from "./pairing.service";

/**
 * Endpoint for child app when typing or scanning code.
 * Immediately informs parent's portal with loading spinner.
 */
export const initiatePairingHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { code, deviceInfo } = req.body;

    const result = await PairingService.initiatePairing({
      code,
      deviceInfo,
    });

    respond(res, result);
  },
);

/**
 * Endpoint for child app to confirm and finalize device link.
 * Issues child auth token and notifies parent portal with success state.
 */
export const confirmPairingHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { code, pairingToken, deviceInfo } = req.body;

    const result = await PairingService.confirmPairing({
      code,
      pairingToken,
      deviceInfo,
    });

    respond(res, result, 201);
  },
);

/**
 * Endpoint for parent to unlink the child device.
 */
export const unpairChildHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;

    const result = await PairingService.unpairChild(parentId, childId);

    respond(res, result);
  },
);
