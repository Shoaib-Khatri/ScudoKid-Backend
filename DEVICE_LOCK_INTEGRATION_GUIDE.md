# 🔒 React Native Integration Guide: Instant Remote Device Lock ("Pause Phone")

> **Target Platform**: React Native (Android Native Kiosk & iOS)  
> **Backend Base URL**: `/api/v1`  
> **Auth Role**: `parent` (Command Dispatcher) / `child` (Device Lock Enforcement)  

---

## 📑 Table of Contents
1. [Overview & Architecture](#1-overview--architecture)
2. [Handling Critical Phone Scenarios](#2-handling-critical-phone-scenarios)
   - [Scenario 1: Child is Actively Using the Phone (Screen ON)](#scenario-1-child-is-actively-using-the-phone-screen-on)
   - [Scenario 2: Phone is Locked / Screen OFF (Doze Mode)](#scenario-2-phone-is-locked--screen-off-doze-mode)
   - [Scenario 3: Phone is Powered OFF (Reboot / Dead Battery)](#scenario-3-phone-is-powered-off-reboot--dead-battery)
   - [Scenario 4: Device is Offline (No Internet / Airplane Mode)](#scenario-4-device-is-offline-no-internet--airplane-mode)
3. [API Endpoints Specification](#3-api-endpoints-specification)
   - [1. Lock / Unlock Device (`PATCH /api/v1/child/:childId/lock`)](#1-lock--unlock-device-patch-apiv1childchildidlock)
   - [2. Read Child Status & Lock State (`GET /api/v1/child/:childId`)](#2-read-child-status--lock-state-get-apiv1childchildid)
   - [3. Child Active Policies Reconcile (`GET /api/v1/child/policies`)](#3-child-active-policies-reconcile-get-apiv1childpolicies)
4. [Real-Time WebSocket & Socket.IO Specifications](#4-real-time-websocket--socketio-specifications)
5. [React Native Child App Implementation](#5-react-native-child-app-implementation)
   - [Step 1: Local Device Lock Storage (`deviceLockStorage.ts`)](#step-1-local-device-lock-storage-devicelockstoragets)
   - [Step 2: Headless Background FCM Task (`index.js`)](#step-2-headless-background-fcm-task-indexjs)
   - [Step 3: Real-Time Socket Listener Hook (`useDeviceLock.ts`)](#step-3-real-time-socket-listener-hook-usedevicelockts)
   - [Step 4: Startup Reconciler (`useStartupLockSync.ts`)](#step-4-startup-reconciler-usestartuplocksyncts)
6. [Android Native Enforcement Layer (Kotlin)](#6-android-native-enforcement-layer-kotlin)
   - [6.1 Native Bridge Module (`DeviceLockModule.kt`)](#61-native-bridge-module-devicelockmodulekt)
   - [6.2 Full-Screen Kiosk Lock Activity (`DeviceLockedActivity.kt`)](#62-full-screen-kiosk-lock-activity-devicelockedactivitykt)
   - [6.3 Accessibility Service Enforcement (`AppBlockerAccessibilityService.kt`)](#63-accessibility-service-enforcement-appblockeraccessibilityservicekt)
   - [6.4 Manifest Permissions & Activity Declaration](#64-manifest-permissions--activity-declaration)
7. [Testing & QA Verification Checklist](#7-testing--qa-verification-checklist)

---

## 1. Overview & Architecture

The **Instant Remote Device Lock** feature gives parents the power to immediately pause their child's device (e.g. for dinner time, study hours, bedtime, or disciplinary pauses).

When a parent locks the phone:
1. The backend persists the lock state in PostgreSQL (`isDeviceLocked = true`).
2. The backend immediately executes a **Dual-Channel Cloud Dispatch**:
   - **Channel A (Instant Socket.IO)**: Delivers in **< 100ms** to connected child devices.
   - **Channel B (High-Priority Silent FCM Push)**: Bypasses Android Doze mode and queues in Google Cloud if the phone is offline.
3. The child app triggers a native Android **Kiosk Lock Screen** that draws over all apps, disables Home & Recents buttons, and displays a custom parent message while keeping emergency calling accessible.

```
┌─────────────────┐                      ┌────────────────────┐                      ┌──────────────────────┐
│   Parent App    │                      │  ScudoKid Backend  │                      │     Child Device     │
└────────┬────────┘                      └─────────┬──────────┘                      └──────────┬───────────┘
         │                                         │                                            │
         │─── 1. PATCH /child/:childId/lock ──────►│                                            │
         │    { isLocked: true, reason: "..." }    │                                            │
         │                                         │── 2. Persist in Database                   │
         │                                         │      (isDeviceLocked = true)               │
         │                                         │                                            │
         │                                         ├─► 3a. Socket.IO (Instant if Awake) ───────►│ Launch Full-Screen
         │                                         │                                            │ Lock Overlay
         │                                         └─► 3b. High-Priority Silent FCM Push ──────►│ (Wakes Doze Mode /
         │                                                 (Wakes CPU, Sets Native Lock Flag)   │  Delivers on Boot)
         │                                                                                      │
         │◄─── 5. Socket: device:lock_acknowledged ┴── 4. Socket: device:lock_synced ───────────┤
```

---

## 2. Handling Critical Phone Scenarios

### Scenario 1: Child is Actively Using the Phone (Screen ON)
* **Delivery**: The child app is connected via WebSocket (`socket.io`).
* **Behavior**: The backend emits `device:remote_lock`. The app immediately invokes native Android `DeviceLockedActivity`, stealing window focus and covering the screen within **50–100ms**.

### Scenario 2: Phone is Locked / Screen OFF (Doze Mode)
* **Delivery**: Sockets are frozen by the OS. The backend sends a **High-Priority Silent FCM Push** (`priority: "high"`, `content-available: 1`).
* **Behavior**: Google Play Services wakes the device CPU in the background. The headless task in `index.js` writes `isDeviceLocked = true` to native `SharedPreferences`. The moment the child presses the power button, the lock screen is already active.

### Scenario 3: Phone is Powered OFF (Reboot / Dead Battery)
* **Delivery**: FCM holds the push message in Google's cloud queue.
* **Behavior**: When the child powers on the phone, the OS `BOOT_COMPLETED` receiver reads `isDeviceLocked` from persistent storage and immediately launches `DeviceLockedActivity` before the launcher allows the child to open apps. The app also verifies status via `GET /api/v1/child/:childId`.

### Scenario 4: Device is Offline (No Internet / Airplane Mode)
* If the phone was *already locked* before going offline, it **stays locked** because the lock state is stored in persistent native storage (`SharedPreferences`).
* If the parent sends an unlock command while offline, the phone unlocks the second it regains internet connectivity.

---

## 3. API Endpoints Specification

### 1. Lock / Unlock Device (`PATCH /api/v1/child/:childId/lock`)
Used by the **Parent App** to remotely lock or unlock the child's device.

* **Method**: `PATCH`
* **Path**: `/api/v1/child/:childId/lock`
* **Headers**: `Authorization: Bearer <PARENT_JWT_TOKEN>`
* **Request Body**:
  ```json
  {
    "isLocked": true,
    "reason": "Dinner time! Please come to the dining table."
  }
  ```
* **Success Response (HTTP 200)**:
  ```json
  {
    "meta": {
      "status": 200,
      "message": "success"
    },
    "data": {
      "childId": "9e052a11-d682-4cb0-b36d-9ab48cbb4789",
      "isDeviceLocked": true,
      "deviceLockedAt": "2026-10-26T12:00:00.000Z",
      "deviceLockReason": "Dinner time! Please come to the dining table.",
      "message": "Child device was locked successfully."
    }
  }
  ```

---

### 2. Read Child Status & Lock State (`GET /api/v1/child/:childId`)
Used by the **Parent App** (or child app) to read complete child status including device lock attributes.

* **Method**: `GET`
* **Path**: `/api/v1/child/:childId`
* **Headers**: `Authorization: Bearer <JWT_TOKEN>`
* **Response (Snippet)**:
  ```json
  {
    "meta": { "status": 200, "message": "success" },
    "data": {
      "id": "9e052a11-d682-4cb0-b36d-9ab48cbb4789",
      "name": "Hamza Shoaib",
      "isDeviceLocked": true,
      "deviceLockedAt": "2026-10-26T12:00:00.000Z",
      "deviceLockReason": "Dinner time! Please come to the dining table.",
      "battery": { "level": 85, "isCharging": false },
      "deviceProfile": { "model": "Galaxy A54", "os": "Android" }
    }
  }
  ```

---

### 3. Child Active Policies Reconcile (`GET /api/v1/child/policies`)
Used by the **Child Device** on boot (`BOOT_COMPLETED`), network reconnect, or app launch to reconcile both remote device lock state AND blocked app packages in one fast request.

* **Method**: `GET`
* **Path**: `/api/v1/child/policies`
* **Headers**: `Authorization: Bearer <CHILD_JWT_TOKEN>`
* **Success Response (HTTP 200)**:
  ```json
  {
    "meta": {
      "status": 200,
      "message": "success"
    },
    "data": {
      "childId": "9e052a11-d682-4cb0-b36d-9ab48cbb4789",
      "isDeviceLocked": true,
      "deviceLockedAt": "2026-10-26T12:00:00.000Z",
      "deviceLockReason": "Dinner time! Please come to the dining table.",
      "blockedPackages": [
        "com.zhiliaoapp.musically",
        "com.instagram.android"
      ],
      "totalBlocked": 2,
      "message": "Active policies retrieved successfully."
    }
  }
  ```

---

## 4. Real-Time WebSocket & Socket.IO Specifications

| Direction | Event Name | Payload | Description |
| :--- | :--- | :--- | :--- |
| **Server ➔ Child** | `device:remote_lock` | `{ childId, isLocked: true, reason, timestamp }` | Dispatched instantly when parent locks the phone. |
| **Server ➔ Child** | `device:remote_unlock` | `{ childId, isLocked: false, timestamp }` | Dispatched instantly when parent unlocks the phone. |
| **Child ➔ Server** | `device:lock_synced` | `{ isLocked: boolean, timestamp }` | **Child ACK**: Child device emits confirmation once native lock is active. |
| **Server ➔ Parent** | `device:lock_acknowledged` | `{ childId, childName, isLocked, timestamp }` | Notifies parent app that device is now physically locked. |
| **Server ➔ Parent** | `parent:child_lock_updated` | `{ childId, isLocked, reason, timestamp }` | Broadcast to all parent tabs to update UI toggles in real time. |

---

## 5. React Native Child App Implementation

### Step 1: Local Device Lock Storage (`deviceLockStorage.ts`)
Manages persistent state and notifies the native Android bridge:

```typescript
// src/services/deviceLockStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

const STORAGE_LOCK_KEY = '@scudokid_is_device_locked';
const STORAGE_REASON_KEY = '@scudokid_device_lock_reason';

export const DeviceLockStorage = {
  async isLocked(): Promise<boolean> {
    const val = await AsyncStorage.getItem(STORAGE_LOCK_KEY);
    return val === 'true';
  },

  async getLockReason(): Promise<string> {
    return (await AsyncStorage.getItem(STORAGE_REASON_KEY)) || 'Device locked by parent.';
  },

  async setLockState(isLocked: boolean, reason?: string): Promise<void> {
    const lockReason = reason || 'Your device has been paused by your parent.';
    await AsyncStorage.setItem(STORAGE_LOCK_KEY, isLocked ? 'true' : 'false');
    await AsyncStorage.setItem(STORAGE_REASON_KEY, lockReason);

    // Communicate with native Android Module
    if (NativeModules.DeviceLockModule?.setDeviceLockState) {
      NativeModules.DeviceLockModule.setDeviceLockState(isLocked, lockReason);
    }
  },
};
```

---

### Step 2: Headless Background FCM Task (`index.js`)
Executes when the screen is off or app is closed:

```javascript
// index.js (Root of React Native project)
import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';
import { DeviceLockStorage } from './src/services/deviceLockStorage';

messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  console.log('[FCM Background] Received push:', remoteMessage);

  const type = remoteMessage.data?.type;
  if (type === 'DEVICE_LOCK' || type === 'DEVICE_UNLOCK') {
    try {
      const payload = JSON.parse(remoteMessage.data.payload);
      const isLocked = Boolean(payload.isLocked);
      const reason = payload.reason || 'Device locked by parent.';

      console.log(`[FCM Background] Enforcing device lock: ${isLocked}`);
      await DeviceLockStorage.setLockState(isLocked, reason);
    } catch (err) {
      console.error('[FCM Background] Failed to parse device lock push:', err);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
```

---

### Step 3: Real-Time Socket Listener Hook (`useDeviceLock.ts`)
Listens for live instant commands when WebSocket is connected:

```typescript
// src/hooks/useDeviceLock.ts
import { useEffect } from 'react';
import { Socket } from 'socket.io-client';
import { DeviceLockStorage } from '../services/deviceLockStorage';

export function useDeviceLock(socket: Socket | null) {
  useEffect(() => {
    if (!socket) return;

    const handleLock = async (data: { isLocked: boolean; reason?: string }) => {
      console.log('[Socket] Received instant device lock:', data);
      await DeviceLockStorage.setLockState(true, data.reason);

      // Emit ACK back to server
      socket.emit('device:lock_synced', {
        isLocked: true,
        timestamp: new Date().toISOString(),
      });
    };

    const handleUnlock = async () => {
      console.log('[Socket] Received instant device unlock');
      await DeviceLockStorage.setLockState(false);

      // Emit ACK back to server
      socket.emit('device:lock_synced', {
        isLocked: false,
        timestamp: new Date().toISOString(),
      });
    };

    socket.on('device:remote_lock', handleLock);
    socket.on('device:remote_unlock', handleUnlock);

    return () => {
      socket.off('device:remote_lock', handleLock);
      socket.off('device:remote_unlock', handleUnlock);
    };
  }, [socket]);
}
```

---

### Step 4: Startup Reconciler (`useStartupLockSync.ts`)
Ensures device lock state matches backend upon boot or network reconnection:

```typescript
// src/hooks/useStartupLockSync.ts
import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { DeviceLockStorage } from '../services/deviceLockStorage';

export function useStartupLockSync(childJwtToken: string | null) {
  const syncLockState = async () => {
    if (!childJwtToken) return;

    try {
      const response = await fetch('https://api.scudokid.com/api/v1/child/policies', {
        headers: {
          Authorization: `Bearer ${childJwtToken}`,
        },
      });

      if (response.ok) {
        const json = await response.json();
        const { isDeviceLocked, deviceLockReason } = json.data;
        await DeviceLockStorage.setLockState(Boolean(isDeviceLocked), deviceLockReason);
      }
    } catch (e) {
      console.warn('[DeviceLock] Failed to reconcile lock state from policies API:', e);
    }
  };

  useEffect(() => {
    syncLockState();

    const sub = AppState.addEventListener('change', (state: AppStateStatus) => {
      if (state === 'active') {
        syncLockState();
      }
    });

    return () => sub.remove();
  }, [childJwtToken]);
}
```

---

## 6. Android Native Enforcement Layer (Kotlin)

### 6.1 Native Bridge Module (`DeviceLockModule.kt`)
Place in `android/app/src/main/java/com/scudokid/child/DeviceLockModule.kt`:

```kotlin
package com.scudokid.child

import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class DeviceLockModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    private val PREFS_NAME = "ScudoKidLockPrefs"
    private val KEY_IS_LOCKED = "is_device_locked"
    private val KEY_REASON = "device_lock_reason"

    override fun getName(): String = "DeviceLockModule"

    @ReactMethod
    fun setDeviceLockState(isLocked: Boolean, reason: String) {
        val prefs: SharedPreferences = reactApplicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putBoolean(KEY_IS_LOCKED, isLocked)
            .putString(KEY_REASON, reason)
            .apply()

        if (isLocked) {
            val intent = Intent(reactApplicationContext, DeviceLockedActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("LOCK_REASON", reason)
            }
            reactApplicationContext.startActivity(intent)
        } else {
            // Broadcast to close lock screen activity if open
            val closeIntent = Intent("com.scudokid.child.ACTION_UNLOCK_DEVICE")
            reactApplicationContext.sendBroadcast(closeIntent)
        }
    }
}
```

---

### 6.2 Full-Screen Kiosk Lock Activity (`DeviceLockedActivity.kt`)
Place in `android/app/src/main/java/com/scudokid/child/DeviceLockedActivity.kt`:

```kotlin
package com.scudokid.child

import android.app.Activity
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.Uri
import android.os.Bundle
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView

class DeviceLockedActivity : Activity() {

    private val unlockReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_device_locked)

        // Show over keyguard / lock screen and turn screen on
        window.addFlags(
            WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
            WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
            WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
            WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
        )

        val reason = intent.getStringExtra("LOCK_REASON") ?: "Your device is paused by your parent."
        findViewById<TextView>(R.id.tv_lock_reason).text = reason

        // Emergency speed dial button (e.g., 911 or call parents)
        findViewById<Button>(R.id.btn_emergency_call).setOnClickListener {
            val emergencyIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:911"))
            startActivity(emergencyIntent)
        }

        registerReceiver(unlockReceiver, IntentFilter("com.scudokid.child.ACTION_UNLOCK_DEVICE"))
    }

    override fun onDestroy() {
        super.onDestroy()
        unregisterReceiver(unlockReceiver)
    }

    override fun onBackPressed() {
        // Prevent back press from escaping
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        // If child presses Home or Recent Apps, immediately re-surface the lock activity
        val intent = Intent(this, DeviceLockedActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_REORDER_TO_FRONT)
        }
        startActivity(intent)
    }
}
```

---

### 6.3 Accessibility Service Enforcement (`AppBlockerAccessibilityService.kt`)
In `AppBlockerAccessibilityService.kt`, verify `is_device_locked` on every window state change:

```kotlin
// Inside onAccessibilityEvent:
val lockPrefs = getSharedPreferences("ScudoKidLockPrefs", Context.MODE_PRIVATE)
val isDeviceLocked = lockPrefs.getBoolean("is_device_locked", false)

if (isDeviceLocked) {
    if (event.packageName != applicationContext.packageName) {
        val lockIntent = Intent(this, DeviceLockedActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        startActivity(lockIntent)
    }
}
```

---

### 6.4 Manifest Permissions & Activity Declaration
Add to `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <application>
        <activity
            android:name=".DeviceLockedActivity"
            android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
            android:launchMode="singleTop"
            android:excludeFromRecents="true" />
    </application>
</manifest>
```

---

## 7. Testing & QA Verification Checklist

- [ ] **Test 1: Instant Lock While Screen is Active**
  - Child device is on home screen or playing a game.
  - Parent hits "Lock Phone Now" on Parent App dashboard.
  - Verify `device:remote_lock` arrives via Socket and lock screen takes over the display in **< 100ms**.
  - Verify Home and Recent Apps button presses do not dismiss the lock screen.
- [ ] **Test 2: Lock While Screen is OFF (Doze Mode)**
  - Put child phone to sleep (screen off) for 2 minutes.
  - Parent hits "Lock Phone Now".
  - Verify via `adb logcat | grep FCM` that high-priority silent push wakes the CPU and updates `ScudoKidLockPrefs`.
  - Press phone power button: Verify `DeviceLockedActivity` is immediately displayed on screen.
- [ ] **Test 3: Emergency Call Escape Hatch**
  - On the lock screen, tap the "Emergency Call" button.
  - Verify that the native Android phone dialer opens with `911` (or parent's emergency contact).
- [ ] **Test 4: Instant Remote Unlock**
  - Parent hits "Unlock Phone" via `PATCH /api/v1/child/:childId/lock` (`isLocked: false`).
  - Verify `device:remote_unlock` fires and `DeviceLockedActivity` finishes immediately.
- [ ] **Test 5: Reboot Persistence**
  - Lock phone, then power it off and back on.
  - Verify that upon boot, `DeviceLockedActivity` shows immediately and cannot be bypassed.
