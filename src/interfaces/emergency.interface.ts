export type EmergencyVoiceNoteStatus =
  | "SENT"
  | "DELIVERED"
  | "PLAYING"
  | "PLAYED"
  | "FAILED";

export interface IEmergencyVoiceNoteAttributes {
  id: string;
  parentId: string;
  childId: string;
  audioUrl: string;
  durationSeconds?: number | null;
  title: string;
  message?: string | null;
  overrideSilent: boolean;
  volume: number;
  status: EmergencyVoiceNoteStatus;
  deliveredAt?: Date | string | null;
  playedAt?: Date | string | null;
  acknowledgedAt?: Date | string | null;
  failureReason?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IEmergencyVoiceNoteCreationAttributes {
  id?: string;
  parentId: string;
  childId: string;
  audioUrl: string;
  durationSeconds?: number | null;
  title?: string;
  message?: string | null;
  overrideSilent?: boolean;
  volume?: number;
  status?: EmergencyVoiceNoteStatus;
  deliveredAt?: Date | string | null;
  playedAt?: Date | string | null;
  acknowledgedAt?: Date | string | null;
  failureReason?: string | null;
}

export interface ISendEmergencyVoiceNotePayload {
  childId: string;
  audioUrl?: string;
  durationSeconds?: number;
  title?: string;
  message?: string;
  overrideSilent?: boolean;
  volume?: number;
}

export interface IUpdateVoiceNoteStatusPayload {
  status: EmergencyVoiceNoteStatus;
  failureReason?: string;
}

export interface IEmergencyVoiceNoteItem extends IEmergencyVoiceNoteAttributes {
  child?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

export interface IEmergencyVoiceNotesListResponse {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  voiceNotes: IEmergencyVoiceNoteItem[];
  message: string;
}

export interface ISendVoiceNoteResponse {
  voiceNote: IEmergencyVoiceNoteItem;
  message: string;
}

export interface IUpdateVoiceNoteStatusResponse {
  id: string;
  status: EmergencyVoiceNoteStatus;
  playedAt?: Date | string | null;
  deliveredAt?: Date | string | null;
  failureReason?: string | null;
  message: string;
}

