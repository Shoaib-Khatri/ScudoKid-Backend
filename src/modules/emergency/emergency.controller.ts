import { Request, Response } from "express";
import { asyncHandler } from "../../helpers/asyncHandler";
import { respond } from "../../helpers/response";
import { EmergencyService } from "./emergency.service";

// Parent broadcasts an emergency voice note to child device
export const sendEmergencyVoiceNoteHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;

    const result = await EmergencyService.sendEmergencyVoiceNote(
      parentId,
      req.body,
      req.file,
    );

    respond(res, result, 201);
  },
);

// Parent retrieves history of emergency voice notes sent to a child
export const getChildEmergencyVoiceNotesHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { childId } = req.params;
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 20;

    const result = await EmergencyService.getChildEmergencyVoiceNotes(
      parentId,
      childId,
      page,
      limit,
    );

    respond(res, result, 200);
  },
);

// Parent views details of a single emergency voice note
export const getEmergencyVoiceNoteByIdHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const parentId = req.user!.id;
    const { id } = req.params;

    const result = await EmergencyService.getEmergencyVoiceNoteById(parentId, id);

    respond(res, result, 200);
  },
);

// Child device or parent updates playback status (DELIVERED, PLAYING, PLAYED, FAILED)
export const updateVoiceNoteStatusHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;
    const { status, failureReason } = req.body;

    const result = await EmergencyService.updateVoiceNoteStatus(id, status, failureReason);

    respond(res, result, 200);
  },
);

