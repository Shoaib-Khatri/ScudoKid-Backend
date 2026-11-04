# ScudoKid - Parent Next.js Web Integration Guide
## Emergency Voice Note Broadcast (Auto-Play at Full Volume)

This guide documents how to implement the **Emergency Voice Note (VN) Broadcast** feature in the **ScudoKid Parent Next.js Web Application**. Parents can record and send urgent voice notes directly from their browser, which will override silent mode and auto-play at full volume on the child's device, even when the phone is locked.

---

## 1. Architectural Overview

```
┌─────────────────────────────────┐                 ┌─────────────────────────────────┐
│     Parent Next.js Web App      │                 │     Child React Native App      │
│  - Records audio via browser    │                 │  - Wakes up from Doze mode      │
│  - Uploads via POST /voice-note │                 │  - Overrides DND / Silent       │
│  - Listens to playback progress │                 │  - Auto-plays at 100% volume    │
└────────────────┬────────────────┘                 └────────────────▲────────────────┘
                 │                                                   │
                 │ 1. Multipart POST                                 │ 2. Dual Broadcast
                 │ (audio file + childId)                            │ - Instant Socket ("device:emergency_voice_note")
                 ▼                                                   │ - High-Priority FCM ("EMERGENCY_VOICE_NOTE")
┌────────────────────────────────────────────────────────────────────┴────────────────┐
│                              ScudoKid Backend Server                                │
│  - Stores audio in `/uploads/` & records row in `emergency_voice_notes`             │
│  - Emits command to child socket room `device:<childId>`                            │
│  - Sends high-priority FCM push to wake locked device                               │
│  - Relays playback updates (`DELIVERED`, `PLAYED`) to parent room `user:<parentId>` │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. API Endpoints Reference

All endpoints require parent authentication: `Authorization: Bearer <parent_jwt>`.

### 2.1 Endpoints Summary

| Method | Endpoint | Content-Type | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/v1/emergency/voice-note` | `multipart/form-data` or `application/json` | Broadcasts an emergency voice note to the child's device |
| `GET` | `/api/v1/emergency/voice-notes/:childId` | None | Retrieves paginated history of emergency voice notes sent to a child |
| `GET` | `/api/v1/emergency/voice-note/:id` | None | Retrieves details of a single emergency voice note |

---

### 2.2 Request & Response Payloads

#### `POST /api/v1/emergency/voice-note`

**Multipart Form Data Fields:**
- `childId` *(required, UUID)*: The target child's ID.
- `file` *(required if audioUrl omitted, binary)*: The recorded audio file (`.m4a`, `.mp3`, `.wav`, `.webm`, `.ogg`).
- `audioUrl` *(optional, string)*: Public URL if the audio was uploaded previously.
- `durationSeconds` *(optional, integer)*: Duration of the recording in seconds.
- `title` *(optional, string)*: Alert title (default: `"Emergency Voice Message"`).
- `message` *(optional, string)*: Text caption/transcription (e.g. `"Come home immediately!"`).
- `overrideSilent` *(optional, boolean)*: Force device to bypass silent/DND mode (default: `true`).
- `volume` *(optional, integer, 10–100)*: Output volume percentage (default: `100`).

**Response (`201 Created`):**
```json
{
  "meta": { "status": 201, "message": "Emergency voice note sent to Alex. Audio will auto-play at full volume on device." },
  "data": {
    "voiceNote": {
      "id": "e1f2a3b4-c5d6-7890-ef12-34567890abcd",
      "parentId": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
      "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
      "audioUrl": "/uploads/emergency_vn_1730722100000.webm",
      "durationSeconds": 8,
      "title": "Emergency Voice Message from Mom",
      "message": "Come home immediately!",
      "overrideSilent": true,
      "volume": 100,
      "status": "SENT",
      "deliveredAt": null,
      "playedAt": null,
      "createdAt": "2026-11-04T17:25:00.000Z",
      "child": {
        "id": "c8d2e3f4-5678-4321-9876-abcdef012345",
        "name": "Alex",
        "image": null
      }
    }
  }
}
```

---

## 3. Real-Time Socket.IO Events

The parent portal joins room `user:<parentId>` automatically upon authentication.

### Event: `parent:emergency_vn_status_updated`

Fired whenever the child's device updates its playback progress.

```json
{
  "voiceNoteId": "e1f2a3b4-c5d6-7890-ef12-34567890abcd",
  "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
  "status": "PLAYED",
  "playedAt": "2026-11-04T17:25:12.000Z",
  "deliveredAt": "2026-11-04T17:25:02.000Z",
  "failureReason": null,
  "timestamp": "2026-11-04T17:25:12.000Z"
}
```

**Status Values:**
- `SENT`: Successfully recorded on server and dispatched.
- `DELIVERED`: Received by child phone.
- `PLAYING`: Child phone has initiated full-volume playback.
- `PLAYED`: Audio completed playing on child device.
- `FAILED`: Playback failed (e.g. device audio hardware error).

---

## 4. TypeScript Interfaces (`types/emergency.ts`)

```typescript
export type EmergencyVoiceNoteStatus =
  | "SENT"
  | "DELIVERED"
  | "PLAYING"
  | "PLAYED"
  | "FAILED";

export interface EmergencyVoiceNoteItem {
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
  deliveredAt?: string | null;
  playedAt?: string | null;
  acknowledgedAt?: string | null;
  failureReason?: string | null;
  createdAt: string;
  child?: {
    id: string;
    name: string;
    image?: string | null;
  } | null;
}

export interface EmergencyVNStatusUpdatedEvent {
  voiceNoteId: string;
  childId: string;
  status: EmergencyVoiceNoteStatus;
  playedAt?: string | null;
  deliveredAt?: string | null;
  failureReason?: string | null;
  timestamp: string;
}
```

---

## 5. Next.js Implementation

### 5.1 In-Browser Audio Recorder Hook (`hooks/useAudioRecorder.ts`)

Records voice audio using the browser's native `MediaRecorder` API. Supports WebM / MP4 / WAV containers.

```typescript
"use client";

import { useState, useRef, useCallback } from "react";

export interface AudioRecorderState {
  isRecording: boolean;
  recordingTime: number;
  audioBlob: Blob | null;
  audioUrl: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  resetRecording: () => void;
}

export const useAudioRecorder = (): AudioRecorderState => {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingTime, setRecordingTime] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const startRecording = useCallback(async () => {
    chunksRef.current = [];
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingTime(0);

    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    
    // Choose preferred browser MIME type
    const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : MediaRecorder.isTypeSupported("audio/mp4")
      ? "audio/mp4"
      : "audio/ogg";

    const mediaRecorder = new MediaRecorder(stream, { mimeType });
    mediaRecorderRef.current = mediaRecorder;

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };

    mediaRecorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mimeType });
      const url = URL.createObjectURL(blob);
      setAudioBlob(blob);
      setAudioUrl(url);
      stream.getTracks().forEach((track) => track.stop());
    };

    mediaRecorder.start(200); // 200ms timeslices
    setIsRecording(true);

    timerRef.current = setInterval(() => {
      setRecordingTime((prev) => prev + 1);
    }, 1000);
  }, []);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, [isRecording]);

  const resetRecording = useCallback(() => {
    stopRecording();
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingTime(0);
  }, [stopRecording]);

  return {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    startRecording,
    stopRecording,
    resetRecording,
  };
};
```

---

### 5.2 Component: Emergency Voice Note Modal (`components/emergency/EmergencyVoiceNoteModal.tsx`)

A high-urgency red/rose modal allowing parents to record, preview, set volume/overrides, and dispatch the emergency broadcast.

```tsx
"use client";

import React, { useState } from "react";
import { useAudioRecorder } from "@/hooks/useAudioRecorder";

interface Props {
  childId: string;
  childName: string;
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (voiceNote: any) => void;
}

export const EmergencyVoiceNoteModal: React.FC<Props> = ({
  childId,
  childName,
  isOpen,
  onClose,
  onSuccess,
}) => {
  const {
    isRecording,
    recordingTime,
    audioBlob,
    audioUrl,
    startRecording,
    stopRecording,
    resetRecording,
  } = useAudioRecorder();

  const [message, setMessage] = useState("");
  const [volume, setVolume] = useState(100);
  const [overrideSilent, setOverrideSilent] = useState(true);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSend = async () => {
    if (!audioBlob) {
      setError("Please record a voice note before broadcasting.");
      return;
    }

    setIsSending(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("childId", childId);
      formData.append("file", audioBlob, `emergency_vn_${Date.now()}.webm`);
      formData.append("durationSeconds", String(recordingTime));
      formData.append("title", `Emergency Message from Parent`);
      if (message.trim()) formData.append("message", message.trim());
      formData.append("volume", String(volume));
      formData.append("overrideSilent", String(overrideSilent));

      const res = await fetch("/api/v1/emergency/voice-note", {
        method: "POST",
        body: formData,
      });

      const json = await res.json();
      if (res.ok) {
        resetRecording();
        onSuccess(json.data.voiceNote);
        onClose();
      } else {
        setError(json.message || "Failed to broadcast emergency voice note.");
      }
    } catch (err: any) {
      setError(err.message || "Network error sending emergency voice note.");
    } finally {
      setIsSending(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const remaining = sec % 60;
    return `${mins}:${remaining < 10 ? "0" : ""}${remaining}`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <div className="bg-white dark:bg-zinc-900 rounded-3xl max-w-lg w-full border border-rose-300 dark:border-rose-900/60 shadow-2xl p-6 space-y-6">
        {/* Header with Urgency Banner */}
        <div className="flex items-center justify-between border-b border-rose-100 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-rose-100 dark:bg-rose-950 flex items-center justify-center text-rose-600">
              🚨
            </div>
            <div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">
                Emergency Voice Note
              </h2>
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                Auto-plays at {volume}% volume on {childName}&apos;s locked device
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              resetRecording();
              onClose();
            }}
            className="text-gray-400 hover:text-gray-600 text-sm font-bold p-2"
          >
            ✕
          </button>
        </div>

        {error && (
          <div className="p-3 bg-rose-50 text-rose-700 text-xs rounded-xl border border-rose-200">
            {error}
          </div>
        )}

        {/* Recording Visualizer */}
        <div className="flex flex-col items-center justify-center py-6 bg-rose-50/50 dark:bg-rose-950/20 rounded-2xl border border-rose-100 dark:border-rose-900/30">
          <div className="text-3xl font-mono font-bold text-gray-900 dark:text-white mb-4">
            {formatSeconds(recordingTime)}
          </div>

          {!audioUrl ? (
            <button
              onClick={isRecording ? stopRecording : startRecording}
              className={`h-20 w-20 rounded-full flex items-center justify-center transition shadow-lg ${
                isRecording
                  ? "bg-rose-600 text-white animate-pulse"
                  : "bg-rose-500 hover:bg-rose-600 text-white"
              }`}
            >
              {isRecording ? "⏹ Stop" : "🎙 Record"}
            </button>
          ) : (
            <div className="w-full px-6 space-y-3">
              <audio src={audioUrl} controls className="w-full h-10" />
              <button
                onClick={resetRecording}
                className="text-xs text-gray-500 hover:text-rose-600 underline text-center w-full block"
              >
                Re-record Voice Note
              </button>
            </div>
          )}
        </div>

        {/* Emergency Caption */}
        <div>
          <label className="text-xs font-semibold text-gray-700 dark:text-gray-300">
            Emergency Caption / Text (Displayed on Wake Screen)
          </label>
          <input
            type="text"
            placeholder="e.g. Come home immediately!"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            className="mt-1.5 w-full px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-800 text-gray-900 dark:text-white"
          />
        </div>

        {/* Volume & Silence Override Controls */}
        <div className="space-y-3 p-4 bg-gray-50 dark:bg-zinc-800/50 rounded-2xl">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-700 dark:text-gray-300">
              Playback Volume
            </span>
            <span className="font-bold text-rose-600">{volume}%</span>
          </div>
          <input
            type="range"
            min="30"
            max="100"
            step="5"
            value={volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            className="w-full accent-rose-600 cursor-pointer"
          />

          <label className="flex items-center gap-2 cursor-pointer pt-2">
            <input
              type="checkbox"
              checked={overrideSilent}
              onChange={(e) => setOverrideSilent(e.target.checked)}
              className="accent-rose-600 rounded"
            />
            <span className="text-xs text-gray-600 dark:text-gray-400 font-medium">
              Bypass Do Not Disturb and device silent mode (Recommended)
            </span>
          </label>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-3">
          <button
            onClick={() => {
              resetRecording();
              onClose();
            }}
            className="flex-1 py-3 text-sm font-semibold rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-zinc-800 text-gray-700 dark:text-gray-300"
          >
            Cancel
          </button>
          <button
            disabled={!audioBlob || isSending}
            onClick={handleSend}
            className="flex-1 py-3 text-sm font-bold rounded-xl bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 shadow-lg shadow-rose-600/30"
          >
            {isSending ? "Broadcasting..." : "Broadcast Alert 🚨"}
          </button>
        </div>
      </div>
    </div>
  );
};
```

---

### 5.3 Component: Voice Notes History Feed (`components/emergency/EmergencyVoiceNotesHistory.tsx`)

Displays sent voice notes with live status updates (`SENT` &rarr; `DELIVERED` &rarr; `PLAYED`).

```tsx
"use client";

import React, { useEffect, useState, useCallback } from "react";
import { useSocket } from "@/context/SocketContext";
import { EmergencyVoiceNoteItem, EmergencyVNStatusUpdatedEvent } from "@/types/emergency";

interface Props {
  childId: string;
}

export const EmergencyVoiceNotesHistory: React.FC<Props> = ({ childId }) => {
  const { socket } = useSocket();
  const [voiceNotes, setVoiceNotes] = useState<EmergencyVoiceNoteItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`/api/v1/emergency/voice-notes/${childId}`);
      const json = await res.json();
      if (res.ok) {
        setVoiceNotes(json.data.voiceNotes);
      }
    } finally {
      setIsLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  // Real-time socket playback status update listener
  useEffect(() => {
    if (!socket) return;

    const handleStatusUpdate = (payload: EmergencyVNStatusUpdatedEvent) => {
      if (payload.childId !== childId) return;

      setVoiceNotes((prev) =>
        prev.map((vn) =>
          vn.id === payload.voiceNoteId
            ? {
                ...vn,
                status: payload.status,
                playedAt: payload.playedAt || vn.playedAt,
                deliveredAt: payload.deliveredAt || vn.deliveredAt,
                failureReason: payload.failureReason || vn.failureReason,
              }
            : vn
        )
      );
    };

    socket.on("parent:emergency_vn_status_updated", handleStatusUpdate);

    return () => {
      socket.off("parent:emergency_vn_status_updated", handleStatusUpdate);
    };
  }, [socket, childId]);

  const renderBadge = (status: string) => {
    switch (status) {
      case "PLAYED":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
            ✓ Played on Device
          </span>
        );
      case "PLAYING":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400 animate-pulse">
            🔊 Playing Right Now
          </span>
        );
      case "DELIVERED":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-400">
            Delivered to Phone
          </span>
        );
      case "FAILED":
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-400">
            Playback Failed
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-gray-100 text-gray-600 dark:bg-zinc-800 dark:text-gray-400">
            Sent
          </span>
        );
    }
  };

  if (isLoading) {
    return <div className="text-center py-6 text-sm text-gray-500">Loading history...</div>;
  }

  if (voiceNotes.length === 0) {
    return (
      <div className="text-center py-8 bg-gray-50 dark:bg-zinc-900 rounded-2xl border border-dashed border-gray-200 dark:border-zinc-800">
        <p className="text-sm text-gray-500">No emergency voice notes have been sent.</p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {voiceNotes.map((vn) => (
        <div
          key={vn.id}
          className="p-4 rounded-2xl bg-white dark:bg-zinc-900 border border-gray-200 dark:border-zinc-800 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <div>
              <h4 className="font-bold text-sm text-gray-900 dark:text-white">
                {vn.title}
              </h4>
              <p className="text-xs text-gray-400">
                {new Date(vn.createdAt).toLocaleString()}
              </p>
            </div>
            {renderBadge(vn.status)}
          </div>

          {vn.message && (
            <p className="text-xs text-gray-600 dark:text-gray-300 italic bg-gray-50 dark:bg-zinc-800/50 p-2.5 rounded-xl">
              &ldquo;{vn.message}&rdquo;
            </p>
          )}

          <div className="flex items-center gap-4">
            <audio src={vn.audioUrl} controls className="flex-1 h-9" />
            <span className="text-xs text-gray-400 font-medium">
              Vol: {vn.volume}%
            </span>
          </div>

          {vn.playedAt && (
            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
              Completed playback at: {new Date(vn.playedAt).toLocaleTimeString()}
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
```

