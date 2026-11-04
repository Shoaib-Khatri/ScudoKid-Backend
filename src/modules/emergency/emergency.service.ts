import Boom from "@hapi/boom";
import { EmergencyRepository } from "./emergency.repository";
import { OnboardingRepository } from "../onboarding/onboarding.repository";
import { NotificationService } from "../notification/notification.service";
import { FirebaseService } from "../../services/firebase.service";
import { emitToDevice, emitToUser } from "../../socket";
import { SOCKET_EVENTS } from "../../constant/socket";
import { UPLOAD_URL_PREFIX } from "../../middleware/upload.middleware";
import {
  ISendEmergencyVoiceNotePayload,
  IEmergencyVoiceNotesListResponse,
  ISendVoiceNoteResponse,
  IUpdateVoiceNoteStatusResponse,
  EmergencyVoiceNoteStatus,
} from "../../interfaces/emergency.interface";

/**
 * Parent sends an Emergency Voice Note to a child.
 * Dispatches via instant Socket.IO and high-priority background FCM data push.
 * The child device will wake up, override silent/DND mode, boost volume to 100%,
 * and auto-play the voice message even while screen is locked.
 */
export const sendEmergencyVoiceNote = async (
  parentId: string,
  rawPayload: ISendEmergencyVoiceNotePayload,
  file?: Express.Multer.File,
): Promise<ISendVoiceNoteResponse> => {
  const { childId } = rawPayload;
  if (!childId) {
    throw Boom.badRequest("childId is required.");
  }

  const child = await OnboardingRepository.findChildForParentOrThrow(childId, parentId);

  // Resolve audio URL from uploaded file or payload
  let audioUrl = rawPayload.audioUrl;
  if (file) {
    audioUrl = `${UPLOAD_URL_PREFIX}/${file.filename}`;
  }

  if (!audioUrl || !audioUrl.trim()) {
    throw Boom.badRequest("Audio file upload or audioUrl is required.");
  }

  const durationSeconds = rawPayload.durationSeconds
    ? Math.max(1, Math.floor(Number(rawPayload.durationSeconds)))
    : null;
  const title = rawPayload.title?.trim() || "Emergency Voice Message";
  const message = rawPayload.message?.trim() || null;
  const overrideSilent = rawPayload.overrideSilent !== undefined ? Boolean(rawPayload.overrideSilent) : true;
  const volume = rawPayload.volume !== undefined
    ? Math.max(10, Math.min(100, Math.floor(Number(rawPayload.volume))))
    : 100;

  // 1. Persist Emergency Voice Note in database
  const voiceNoteInstance = await EmergencyRepository.createVoiceNote({
    parentId,
    childId,
    audioUrl,
    durationSeconds,
    title,
    message,
    overrideSilent,
    volume,
    status: "SENT",
  });

  const voiceNote = voiceNoteInstance.toJSON() as any;
  const timestamp = new Date().toISOString();

  const commandPayload = {
    voiceNoteId: voiceNote.id,
    audioUrl,
    title,
    message,
    overrideSilent,
    volume,
    durationSeconds,
    timestamp,
  };

  // 2. Instant Socket delivery (if child device socket is connected)
  emitToDevice(childId, SOCKET_EVENTS.EMERGENCY_VOICE_NOTE, commandPayload);

  // 3. High-Priority FCM silent data push to wake phone from Doze mode and play audio
  await FirebaseService.sendDataPushToChild(childId, "EMERGENCY_VOICE_NOTE", commandPayload);

  // 4. Record critical parent notification in Notification table
  NotificationService.dispatchNotification({
    parentId,
    childId,
    type: "SYSTEM",
    title: "Emergency Voice Note Broadcasted",
    message: `Emergency voice note sent to ${child.name}. Device will play audio at ${volume}% volume.`,
    severity: "critical",
    data: {
      voiceNoteId: voiceNote.id,
      audioUrl,
      durationSeconds,
      volume,
    },
  }).catch(() => {});

  return {
    voiceNote,
    message: `Emergency voice note sent to ${child.name}. Audio will auto-play at full volume on device.`,
  };
};

/**
 * Child device reports playback status (DELIVERED, PLAYING, PLAYED, FAILED).
 */
export const updateVoiceNoteStatus = async (
  voiceNoteId: string,
  status: EmergencyVoiceNoteStatus,
  failureReason?: string,
): Promise<IUpdateVoiceNoteStatusResponse> => {
  const updated = await EmergencyRepository.updateVoiceNoteStatus(voiceNoteId, status, failureReason);

  const timestamp = new Date().toISOString();

  // Notify parent socket room of updated delivery / playback status
  emitToUser(updated.parentId, SOCKET_EVENTS.EMERGENCY_VN_STATUS_UPDATED, {
    voiceNoteId: updated.id,
    childId: updated.childId,
    status: updated.status,
    playedAt: updated.playedAt,
    deliveredAt: updated.deliveredAt,
    failureReason: updated.failureReason,
    timestamp,
  });

  return {
    id: updated.id,
    status: updated.status as EmergencyVoiceNoteStatus,
    playedAt: updated.playedAt,
    deliveredAt: updated.deliveredAt,
    failureReason: updated.failureReason,
    message: `Emergency voice note status updated to ${status}.`,
  };
};

/**
 * Parent views history of emergency voice notes sent to a child.
 */
export const getChildEmergencyVoiceNotes = async (
  parentId: string,
  childId: string,
  page = 1,
  limit = 20,
): Promise<IEmergencyVoiceNotesListResponse> => {
  await OnboardingRepository.findChildForParentOrThrow(childId, parentId);
  return EmergencyRepository.getVoiceNotesByChild(parentId, childId, page, limit);
};

/**
 * Retrieves a single emergency voice note by ID.
 */
export const getEmergencyVoiceNoteById = async (
  parentId: string,
  id: string,
) => {
  const note = await EmergencyRepository.getVoiceNoteById(id, parentId);
  if (!note) {
    throw Boom.notFound("Emergency voice note not found.");
  }
  return {
    voiceNote: note.toJSON(),
    message: "Emergency voice note retrieved successfully.",
  };
};

export const EmergencyService = {
  sendEmergencyVoiceNote,
  updateVoiceNoteStatus,
  getChildEmergencyVoiceNotes,
  getEmergencyVoiceNoteById,
};

export default EmergencyService;

