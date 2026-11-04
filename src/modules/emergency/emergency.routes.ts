import { Router } from "express";
import {
  sendEmergencyVoiceNoteHandler,
  getChildEmergencyVoiceNotesHandler,
  getEmergencyVoiceNoteByIdHandler,
  updateVoiceNoteStatusHandler,
} from "./emergency.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Parent broadcasts emergency voice note to child device (multipart/form-data audio or audioUrl)
router.post(
  "/voice-note",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  sendEmergencyVoiceNoteHandler,
);

// Parent retrieves history of emergency voice notes for a child
router.get(
  "/voice-notes/:childId",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildEmergencyVoiceNotesHandler,
);

// Parent retrieves details of a specific emergency voice note
router.get(
  "/voice-note/:id",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getEmergencyVoiceNoteByIdHandler,
);

// Child device reports delivery or playback progress (supports both PATCH and PUT)
router.patch(
  "/voice-note/:id/status",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD, UserRoles.PARENT]),
  updateVoiceNoteStatusHandler,
);
router.put(
  "/voice-note/:id/status",
  authMiddleware,
  authorizeRoles([UserRoles.CHILD, UserRoles.PARENT]),
  updateVoiceNoteStatusHandler,
);

export default router;

