import Boom from "@hapi/boom";
import { EmergencyVoiceNote, EmergencyVoiceNoteInstance } from "../../models/EmergencyVoiceNote";
import { Child } from "../../models/Child";
import {
  IEmergencyVoiceNoteCreationAttributes,
  IEmergencyVoiceNotesListResponse,
  IEmergencyVoiceNoteItem,
  EmergencyVoiceNoteStatus,
} from "../../interfaces/emergency.interface";

export const createVoiceNote = async (
  payload: IEmergencyVoiceNoteCreationAttributes,
): Promise<EmergencyVoiceNoteInstance> => {
  const created = await EmergencyVoiceNote.create({
    parentId: payload.parentId,
    childId: payload.childId,
    audioUrl: payload.audioUrl,
    durationSeconds: payload.durationSeconds || null,
    title: payload.title || "Emergency Voice Message",
    message: payload.message || null,
    overrideSilent: payload.overrideSilent !== undefined ? payload.overrideSilent : true,
    volume: payload.volume !== undefined ? payload.volume : 100,
    status: payload.status || "SENT",
  });

  return (await EmergencyVoiceNote.findByPk(created.id, {
    include: [
      {
        model: Child,
        as: "child",
        attributes: ["id", "name", "image"],
      },
    ],
  })) as EmergencyVoiceNoteInstance;
};

export const getVoiceNotesByChild = async (
  parentId: string,
  childId: string,
  page = 1,
  limit = 20,
): Promise<IEmergencyVoiceNotesListResponse> => {
  const safePage = Math.max(1, page);
  const safeLimit = Math.min(100, Math.max(1, limit));
  const offset = (safePage - 1) * safeLimit;

  const { count: total, rows } = await EmergencyVoiceNote.findAndCountAll({
    where: { parentId, childId },
    include: [
      {
        model: Child,
        as: "child",
        attributes: ["id", "name", "image"],
      },
    ],
    order: [["createdAt", "DESC"]],
    limit: safeLimit,
    offset,
  });

  const voiceNotes: IEmergencyVoiceNoteItem[] = rows.map(
    (r) => r.toJSON() as IEmergencyVoiceNoteItem,
  );

  return {
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: Math.ceil(total / safeLimit) || 1,
    voiceNotes,
    message: voiceNotes.length > 0
      ? "Emergency voice notes retrieved successfully."
      : "No emergency voice notes sent yet.",
  };
};

export const getVoiceNoteById = async (
  id: string,
  parentId?: string,
): Promise<EmergencyVoiceNoteInstance | null> => {
  const where: any = { id };
  if (parentId) {
    where.parentId = parentId;
  }

  return (await EmergencyVoiceNote.findOne({
    where,
    include: [
      {
        model: Child,
        as: "child",
        attributes: ["id", "name", "image"],
      },
    ],
  })) as EmergencyVoiceNoteInstance | null;
};

export const updateVoiceNoteStatus = async (
  id: string,
  status: EmergencyVoiceNoteStatus,
  failureReason?: string,
): Promise<EmergencyVoiceNoteInstance> => {
  const note = await EmergencyVoiceNote.findByPk(id, {
    include: [
      {
        model: Child,
        as: "child",
        attributes: ["id", "name", "image"],
      },
    ],
  });

  if (!note) {
    throw Boom.notFound("Emergency voice note not found.");
  }

  const now = new Date();
  const updates: any = { status };

  if (status === "DELIVERED" && !note.deliveredAt) {
    updates.deliveredAt = now;
  }
  if (status === "PLAYED" || status === "PLAYING") {
    if (!note.deliveredAt) updates.deliveredAt = now;
    if (status === "PLAYED") updates.playedAt = now;
  }
  if (status === "FAILED") {
    updates.failureReason = failureReason || "Playback failed on device.";
  }
  updates.acknowledgedAt = now;

  await note.update(updates);
  return note;
};

export const EmergencyRepository = {
  createVoiceNote,
  getVoiceNotesByChild,
  getVoiceNoteById,
  updateVoiceNoteStatus,
};

export default EmergencyRepository;

