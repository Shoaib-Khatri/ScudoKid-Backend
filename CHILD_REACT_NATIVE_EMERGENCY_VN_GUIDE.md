# ScudoKid - Child React Native App Integration Guide
## Auto-Play Emergency Voice Note at Full Volume (Screen Locked & DND Override)

This guide documents how to implement the **Auto-Play Emergency Voice Note (VN)** receiver in the **ScudoKid Child React Native Application** for Android. When a parent sends an urgent voice note, the child's device will:
1. **Wake up immediately from deep sleep / Doze mode**.
2. **Turn on the device display over the lock screen**.
3. **Bypass Do Not Disturb (DND) and silent mode** using Android's system `STREAM_ALARM`.
4. **Boost the volume to 100% and auto-play the voice note**.
5. **Report playback status (`DELIVERED` &rarr; `PLAYED`) back to the parent in real time**.

---

## 1. Architectural Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                 Child React Native Device                   │
│                                                             │
│   ┌───────────────────────────┐  ┌───────────────────────┐  │
│   │ FCM Background Handler    │  │ WebSocket Listener    │  │
│   │ (Phone Locked / Screen Off│  │ (App Foreground/On)   │  │
│   └─────────────┬─────────────┘  └───────────┬───────────┘  │
│                 │                            │              │
│                 ▼                            ▼              │
│   ┌──────────────────────────────────────────────────────┐  │
│   │         EmergencyAudioPlayer (Native Module)         │  │
│   │  1. Acquires WakeLock & turns on screen              │  │
│   │  2. Routes audio to STREAM_ALARM (bypasses DND)      │  │
│   │  3. Sets AudioManager volume to 100%                 │  │
│   │  4. Plays audio from URL via Android MediaPlayer     │  │
│   └──────────────────────────┬───────────────────────────┘  │
│                              │                              │
│                              ▼                              │
│   ┌──────────────────────────────────────────────────────┐  │
│   │              Playback Acknowledgment                 │  │
│   │  - Reports DELIVERED when received                   │  │
│   │  - Reports PLAYED when audio playback completes      │  │
│   └──────────────────────────┬───────────────────────────┘  │
└──────────────────────────────┼──────────────────────────────┘
                               │
             ┌─────────────────┴─────────────────┐
             │                                   │
      (Primary Channel)                  (REST Fallback)
    WebSocket (Instant)                 HTTP PATCH / PUT
    "device:emergency_vn_acknowledged"  PATCH /emergency/voice-note/:id/status
             │                                   │
             ▼                                   ▼
┌─────────────────────────────────────────────────────────────┐
│                   ScudoKid Backend Server                   │
│  - Records deliveredAt & playedAt in `emergency_voice_notes`│
│  - Relays live update to Parent room: `user:<parentId>`     │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. Why `STREAM_ALARM` is Required on Android

Standard media streams (`STREAM_MUSIC`) are muted when a phone is set to silent or Do Not Disturb.
By routing the emergency voice note to **`STREAM_ALARM`** with `AudioAttributes.USAGE_ALARM`:
- **Android treats it as a critical alarm**, which **bypasses silent switches and DND**.
- The volume can be boosted directly via `AudioManager.setStreamVolume(STREAM_ALARM, maxVolume, ...)`.
- The screen can be turned on and displayed over the lock screen using `FLAG_SHOW_WHEN_LOCKED` and `FLAG_TURN_SCREEN_ON`.

---

## 3. Android Native Permissions & Manifest Setup

Add the following permissions in `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Required for waking device from sleep -->
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <!-- Required for adjusting alarm stream volume -->
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />

    <!-- Required for foreground playback service -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK" />

    <!-- Required for bypassing Do Not Disturb (Android 6.0+) -->
    <uses-permission android:name="android.permission.ACCESS_NOTIFICATION_POLICY" />

    <application ...>
        <!-- Ensure MainActivity can turn on screen over lock screen -->
        <activity
            android:name=".MainActivity"
            android:showWhenLocked="true"
            android:turnScreenOn="true"
            android:showOnLockScreen="true"
            ...>
        </activity>
    </application>
</manifest>
```

---

## 4. Native Android Module: `EmergencyAudioModule.java`

Create `android/app/src/main/java/com/scudokid/EmergencyAudioModule.java`:

```java
package com.scudokid;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.PowerManager;
import android.view.WindowManager;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableMap;
import com.facebook.react.modules.core.DeviceEventManagerModule;

public class EmergencyAudioModule extends ReactContextBaseJavaModule {
    private final ReactApplicationContext reactContext;
    private MediaPlayer mediaPlayer;
    private PowerManager.WakeLock wakeLock;

    public EmergencyAudioModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
    }

    @Override
    public String getName() {
        return "EmergencyAudioModule";
    }

    /**
     * Wakes the device, turns on the screen, boosts volume to max,
     * and auto-plays the emergency voice note via STREAM_ALARM.
     */
    @ReactMethod
    public void playEmergencyAudio(String audioUrl, int volumePercent, boolean overrideSilent, Promise promise) {
        try {
            // 1. Acquire Full WakeLock to wake device CPU and screen
            PowerManager powerManager = (PowerManager) reactContext.getSystemService(Context.POWER_SERVICE);
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
            wakeLock = powerManager.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ACQUIRE_CAUSES_WAKEUP | PowerManager.ON_AFTER_RELEASE,
                "ScudoKid:EmergencyVoiceNoteWakeLock"
            );
            wakeLock.acquire(60 * 1000L); // 60 seconds safety timeout

            // 2. Turn on screen over lock screen
            if (getCurrentActivity() != null) {
                getCurrentActivity().runOnUiThread(() -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                        getCurrentActivity().setShowWhenLocked(true);
                        getCurrentActivity().setTurnScreenOn(true);
                    } else {
                        getCurrentActivity().getWindow().addFlags(
                            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD |
                            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON |
                            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                        );
                    }
                });
            }

            // 3. Set STREAM_ALARM volume (bypasses DND and Silent Switch)
            AudioManager audioManager = (AudioManager) reactContext.getSystemService(Context.AUDIO_SERVICE);
            int maxVolume = audioManager.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            int targetVolume = Math.round((volumePercent / 100.0f) * maxVolume);
            if (targetVolume <= 0) targetVolume = maxVolume;

            audioManager.setStreamVolume(AudioManager.STREAM_ALARM, targetVolume, 0);

            // 4. Configure MediaPlayer with USAGE_ALARM attributes
            if (mediaPlayer != null) {
                mediaPlayer.release();
            }
            mediaPlayer = new MediaPlayer();

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                AudioAttributes attributes = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                mediaPlayer.setAudioAttributes(attributes);
            } else {
                mediaPlayer.setAudioStreamType(AudioManager.STREAM_ALARM);
            }

            mediaPlayer.setDataSource(audioUrl);
            mediaPlayer.prepareAsync();

            mediaPlayer.setOnPreparedListener(mp -> {
                mp.start();
                sendEvent("onEmergencyAudioStarted", null);
            });

            mediaPlayer.setOnCompletionListener(mp -> {
                sendEvent("onEmergencyAudioCompleted", null);
                if (wakeLock != null && wakeLock.isHeld()) {
                    wakeLock.release();
                }
            });

            mediaPlayer.setOnErrorListener((mp, what, extra) -> {
                WritableMap errorMap = Arguments.createMap();
                errorMap.putString("error", "MediaPlayer error: " + what + ", " + extra);
                sendEvent("onEmergencyAudioFailed", errorMap);
                if (wakeLock != null && wakeLock.isHeld()) {
                    wakeLock.release();
                }
                return true;
            });

            promise.resolve(true);
        } catch (Exception e) {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
            promise.reject("PLAYBACK_ERROR", e.getMessage());
        }
    }

    /**
     * Stops any currently playing emergency voice note.
     */
    @ReactMethod
    public void stopEmergencyAudio(Promise promise) {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
                mediaPlayer = null;
            } catch (Exception ignored) {}
        }
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        promise.resolve(true);
    }

    private void sendEvent(String eventName, WritableMap params) {
        reactContext
            .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter.class)
            .emit(eventName, params);
    }
}
```

### Register the package in `EmergencyAudioPackage.java`:

```java
package com.scudokid;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class EmergencyAudioPackage implements ReactPackage {
    @Override
    public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
        List<NativeModule> modules = new ArrayList<>();
        modules.add(new EmergencyAudioModule(reactContext));
        return modules;
    }

    @Override
    public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
        return Collections.emptyList();
    }
}
```
Add `new EmergencyAudioPackage()` to `getPackages()` in `MainApplication.java`.

---

## 5. React Native JavaScript Implementation

### 5.1 Emergency Audio Service Bridge (`services/emergencyAudioService.ts`)

```typescript
import { NativeModules, NativeEventEmitter } from "react-native";
import { socket } from "./socket";
import { apiClient } from "./api";

const { EmergencyAudioModule } = NativeModules;
const eventEmitter = new NativeEventEmitter(EmergencyAudioModule);

export interface EmergencyVoiceNotePayload {
  voiceNoteId: string;
  audioUrl: string;
  title: string;
  message?: string | null;
  overrideSilent: boolean;
  volume: number;
  durationSeconds?: number | null;
  timestamp: string;
}

/**
 * Acknowledges voice note playback state back to server via Socket or REST fallback.
 */
export const acknowledgeVoiceNoteStatus = async (
  voiceNoteId: string,
  status: "DELIVERED" | "PLAYING" | "PLAYED" | "FAILED",
  failureReason?: string
) => {
  // 1. Primary Socket channel
  if (socket && socket.connected) {
    socket.emit("device:emergency_vn_acknowledged", {
      voiceNoteId,
      status,
      failureReason,
    });
  } else {
    // 2. REST Fallback
    try {
      await apiClient.patch(`/emergency/voice-note/${voiceNoteId}/status`, {
        status,
        failureReason,
      });
    } catch (err) {
      console.warn("Failed to report VN status via REST", err);
    }
  }
};

/**
 * Handles incoming emergency voice note payload.
 */
export const handleIncomingEmergencyVoiceNote = async (
  payload: EmergencyVoiceNotePayload,
  onShowAlertUI?: (payload: EmergencyVoiceNotePayload) => void
) => {
  if (!payload?.audioUrl || !payload?.voiceNoteId) return;

  // Acknowledge receipt
  await acknowledgeVoiceNoteStatus(payload.voiceNoteId, "DELIVERED");

  // Show emergency overlay UI on screen
  onShowAlertUI?.(payload);

  // Set up completion & failure listeners
  const startSub = eventEmitter.addListener("onEmergencyAudioStarted", () => {
    acknowledgeVoiceNoteStatus(payload.voiceNoteId, "PLAYING");
    startSub.remove();
  });

  const completeSub = eventEmitter.addListener("onEmergencyAudioCompleted", () => {
    acknowledgeVoiceNoteStatus(payload.voiceNoteId, "PLAYED");
    completeSub.remove();
  });

  const failSub = eventEmitter.addListener("onEmergencyAudioFailed", (e) => {
    acknowledgeVoiceNoteStatus(payload.voiceNoteId, "FAILED", e?.error);
    failSub.remove();
  });

  // Execute native wake-up & full-volume playback
  try {
    const fullAudioUrl = payload.audioUrl.startsWith("http")
      ? payload.audioUrl
      : `${process.env.API_BASE_URL || "https://api.scudokid.com"}${payload.audioUrl}`;

    await EmergencyAudioModule.playEmergencyAudio(
      fullAudioUrl,
      payload.volume || 100,
      payload.overrideSilent !== false
    );
  } catch (error: any) {
    acknowledgeVoiceNoteStatus(payload.voiceNoteId, "FAILED", error.message);
  }
};
```

---

### 5.2 Headless FCM Background Message Handler (`index.js`)

Catches high-priority FCM data pushes when the phone is locked, asleep, or in Doze mode.

```javascript
import { AppRegistry } from "react-native";
import messaging from "@react-native-firebase/messaging";
import App from "./App";
import { name as appName } from "./app.json";
import { handleIncomingEmergencyVoiceNote } from "./src/services/emergencyAudioService";

// Background / Headless Task for waking phone from deep sleep
messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  console.log("[FCM Background] Received message:", remoteMessage.data);

  if (remoteMessage.data?.type === "EMERGENCY_VOICE_NOTE") {
    try {
      const payload = typeof remoteMessage.data.payload === "string"
        ? JSON.parse(remoteMessage.data.payload)
        : remoteMessage.data;

      // Auto-play emergency audio over lock screen
      await handleIncomingEmergencyVoiceNote(payload);
    } catch (err) {
      console.error("[FCM Background] Error playing emergency voice note", err);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
```

---

### 5.3 Real-Time WebSocket Listener (`services/socketListeners.ts`)

Listens for the emergency broadcast when the socket is connected.

```typescript
import { socket } from "./socket";
import {
  handleIncomingEmergencyVoiceNote,
  EmergencyVoiceNotePayload,
} from "./emergencyAudioService";

export const registerEmergencyVoiceNoteSocketListener = (
  onShowAlertUI: (payload: EmergencyVoiceNotePayload) => void
) => {
  if (!socket) return;

  socket.on("device:emergency_voice_note", (payload: EmergencyVoiceNotePayload) => {
    console.log("[Socket] Received emergency voice note broadcast", payload);
    handleIncomingEmergencyVoiceNote(payload, onShowAlertUI);
  });
};
```

---

### 5.4 Full-Screen Emergency Wake Alert Modal (`components/EmergencyAlertModal.tsx`)

Displays an animated full-screen red warning banner on the child's screen while the audio plays.

```tsx
import React from "react";
import { View, Text, StyleSheet, Modal, TouchableOpacity } from "react-native";
import { EmergencyVoiceNotePayload } from "../services/emergencyAudioService";

interface Props {
  visible: boolean;
  alert: EmergencyVoiceNotePayload | null;
  onDismiss: () => void;
}

export const EmergencyAlertModal: React.FC<Props> = ({ visible, alert, onDismiss }) => {
  if (!visible || !alert) return null;

  return (
    <Modal visible={visible} transparent={false} animationType="fade">
      <View style={styles.container}>
        <View style={styles.pulseBadge}>
          <Text style={styles.icon}>🚨</Text>
          <Text style={styles.badgeText}>PRIORITY EMERGENCY BROADCAST</Text>
        </View>

        <Text style={styles.title}>{alert.title || "Emergency Message from Parent"}</Text>

        {alert.message && (
          <View style={styles.messageCard}>
            <Text style={styles.messageText}>&ldquo;{alert.message}&rdquo;</Text>
          </View>
        )}

        <View style={styles.soundWaveContainer}>
          <Text style={styles.playingText}>🔊 Playing at {alert.volume}% volume...</Text>
        </View>

        <TouchableOpacity style={styles.dismissButton} onPress={onDismiss}>
          <Text style={styles.dismissText}>I Understand / Dismiss</Text>
        </TouchableOpacity>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#991B1B", // Deep Crimson Red
    padding: 24,
    justifyContent: "center",
    alignItems: "center",
  },
  pulseBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.2)",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 24,
  },
  icon: { fontSize: 20, marginRight: 8 },
  badgeText: { color: "white", fontWeight: "900", letterSpacing: 1, fontSize: 12 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    color: "white",
    textAlign: "center",
    marginBottom: 16,
  },
  messageCard: {
    backgroundColor: "rgba(0, 0, 0, 0.3)",
    padding: 20,
    borderRadius: 16,
    width: "100%",
    marginBottom: 32,
  },
  messageText: {
    color: "#FEE2E2",
    fontSize: 16,
    fontStyle: "italic",
    textAlign: "center",
    lineHeight: 24,
  },
  soundWaveContainer: { marginBottom: 40 },
  playingText: { color: "white", fontSize: 14, fontWeight: "600" },
  dismissButton: {
    backgroundColor: "white",
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderRadius: 16,
    width: "100%",
    alignItems: "center",
  },
  dismissText: { color: "#991B1B", fontWeight: "bold", fontSize: 16 },
});
```

