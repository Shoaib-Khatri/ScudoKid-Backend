# 🛡️ React Native Mobile Integration Guide: Remote App Blocking & Enforcement

> **Target Platform**: React Native (Android Native Service & iOS)  
> **Backend Base URL**: `/api/v1`  
> **Auth Role**: `parent` (Command Dispatcher) / `child` (Policy Enforcement)  

---

## 📑 Table of Contents
1. [Architecture & Philosophy](#1-architecture--philosophy)
2. [Handling Complex Scenarios](#2-handling-complex-scenarios)
   - [Scenario 1: Child Phone is Locked (Screen Off / Doze Mode)](#scenario-1-child-phone-is-locked-screen-off--doze-mode)
   - [Scenario 2: Child Phone is Completely OFF (Powered Down / Dead Battery)](#scenario-2-child-phone-is-completely-off-powered-down--dead-battery)
   - [Scenario 3: Device is Offline (No Internet Connection)](#scenario-3-device-is-offline-no-internet-connection)
3. [API Endpoints Specification](#3-api-endpoints-specification)
   - [1. Block / Unblock App (`PATCH /api/v1/apps/:childId/block`)](#1-block--unblock-app-patch-apiv1appschildidblock)
   - [2. Fetch Active Policies (`GET /api/v1/child/policies`)](#2-fetch-active-policies-get-apiv1childpolicies)
   - [3. Complete Child 360° Profile (`GET /api/v1/child/:childId`)](#3-complete-child-360-profile-get-apiv1childchildid)
   - [4. Dedicated Child Policies Read (`GET /api/v1/child/:childId/policies`)](#4-dedicated-child-policies-read-get-apiv1childchildidpolicies)
   - [5. List Child Installed Apps with Icons (`GET /api/v1/apps/:childId`)](#5-list-child-installed-apps-with-icons-get-apiv1appschildid)
4. [Real-Time WebSocket & Socket.IO Specifications](#4-real-time-websocket--socketio-specifications)
5. [React Native Child App Implementation](#5-react-native-child-app-implementation)
   - [Step 1: Local Policy Cache Storage (`policyStorage.ts`)](#step-1-local-policy-cache-storage-policystoragets)
   - [Step 2: Headless Background FCM Receiver (`index.js`)](#step-2-headless-background-fcm-receiver-indexjs)
   - [Step 3: Startup Policy Reconciler Hook (`useAppPolicies.ts`)](#step-3-startup-policy-reconciler-hook-useapppoliciests)
   - [Step 4: Live Socket.IO Listener Hook (`useSocketBlocker.ts`)](#step-4-live-socketio-listener-hook-usesocketblockerts)
6. [Android Native Enforcement Layer (Kotlin)](#6-android-native-enforcement-layer-kotlin)
   - [6.1 Native Accessibility Service (`AppBlockerAccessibilityService.kt`)](#61-native-accessibility-service-appblockeraccessibilityservicekt)
   - [6.2 Full-Screen Blocker Overlay (`BlockedActivity.kt`)](#62-full-screen-blocker-overlay-blockedactivitykt)
   - [6.3 AndroidManifest Permissions & Service Setup](#63-androidmanifest-permissions--service-setup)
7. [Testing & Verification Checklist](#7-testing--verification-checklist)

---

## 1. Architecture & Philosophy

### Core Rule of Parental App Blocking
> **Never rely on the child opening the ScudoKid application, and never make blocking contingent on an active internet query at the exact second the child opens an app.**
>
> The blocking enforcement must live **locally on the child's hardware** (in a fast local key-value cache or SQLite database), enforced natively by an Android background service (`AccessibilityService` or `UsageStatsManager` with `SYSTEM_ALERT_WINDOW`). The backend's responsibility is to update this local cache using a **Dual-Channel Delivery Pipeline** (Instant WebSocket + High-Priority Silent FCM Push).

```
┌─────────────────┐                      ┌────────────────────┐                      ┌──────────────────────┐
│   Parent App    │                      │  ScudoKid Backend  │                      │     Child Device     │
└────────┬────────┘                      └─────────┬──────────┘                      └──────────┬───────────┘
         │                                         │                                            │
         │─── 1. PATCH /apps/:childId/block ──────►│                                            │
         │    { packageName, isBlocked: true }     │                                            │
         │                                         │── 2. Persist in PostgreSQL                 │
         │                                         │      (isBlocked = true)                    │
         │                                         │                                            │
         │                                         ├─► 3a. Socket.IO (Instant if Awake) ───────►│ Update Native
         │                                         │                                            │ Local Cache
         │                                         └─► 3b. High-Priority Silent FCM Push ──────►│ (Wakes Doze Mode /
         │                                                 (Google Cloud Queue with TTL)        │  Delivers on Boot)
         │                                                                                      │
         │◄─── 5. Socket: device:app_block_ack ────┴── 4. Socket: app:block_synced ─────────────┤
```

---

## 2. Handling Complex Scenarios

### Scenario 1: Child Phone is Locked (Screen Off / Doze Mode)
* **The Problem**: When Android is screen-off and stationary, it enters deep **Doze Mode**. Background network sockets (`socket.io`) are frozen or disconnected by the OS to preserve battery life.
* **The Solution**:
  1. The backend automatically dispatches a **High-Priority Silent FCM Push** (`FirebaseService.sendDataPushToChild`).
  2. Google Play Services maintains a persistent, low-power cellular heartbeat that bypasses Doze mode.
  3. When the message arrives, Android wakes up the application CPU in the background for up to 30 seconds.
  4. The headless React Native background handler (`messaging().setBackgroundMessageHandler` in `index.js`) executes without turning on the screen.
  5. It immediately writes the blocked package name to local storage (`SharedPreferences` / `MMKV` / `AsyncStorage`).
  6. **Result**: The moment the child unlocks their phone and attempts to open the app, the native Accessibility Service blocks it immediately.

---

### Scenario 2: Child Phone is Completely OFF (Powered Down / Dead Battery)
* **The Problem**: When the phone is turned off, no code can run, and no network packet can reach the hardware.
* **The Solution (3-Tier Safety Net)**:
  1. **Tier 1 — Backend Database Source of Truth**: The parent's action updates `isBlocked = true` in the backend database immediately.
  2. **Tier 2 — FCM Cloud Queue with TTL**: The FCM push is queued in Google's cloud servers with a default Time-To-Live (`TTL`). When the child powers on their phone and reconnects to cellular/Wi-Fi, Google Play Services immediately delivers the queued push to the background handler.
  3. **Tier 3 — Startup Boot Reconciliation**: When the child phone turns on (`BOOT_COMPLETED`), the ScudoKid child service starts and performs a policy sync via `GET /api/v1/child/policies`. This downloads the fresh list of blocked packages and reconciles the local cache.

---

### Scenario 3: Device is Offline (No Internet Connection)
* If the child puts the phone into **Airplane Mode** or disconnects from the internet, any app that was *already blocked* remains blocked because the blocklist is stored **locally on the device**.
* For new block commands issued while offline, the commands will be delivered automatically via FCM and the startup reconciliation endpoint as soon as network connectivity is restored.

---

## 3. API Endpoints Specification

### 1. Block / Unblock App (`PATCH /api/v1/apps/:childId/block`)
Used by the **Parent App** to remotely block or unblock an application on the child's device.

* **Method**: `PATCH`
* **Path**: `/api/v1/apps/:childId/block`
* **Headers**: `Authorization: Bearer <PARENT_JWT_TOKEN>`
* **Request Body**:
  ```json
  {
    "packageName": "com.zhiliaoapp.musically",
    "isBlocked": true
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
      "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
      "packageName": "com.zhiliaoapp.musically",
      "appName": "TikTok",
      "isBlocked": true,
      "blockedAt": "2026-10-26T10:50:00.000Z",
      "message": "App TikTok was blocked successfully."
    }
  }
  ```

---

### 2. Fetch Active Policies (`GET /api/v1/child/policies`)
Used by the **Child Device** on boot (`BOOT_COMPLETED`), network reconnect, or app launch to reconcile its local blocklist and remote lock status.

* **Method**: `GET`
* **Path**: `/api/v1/child/policies`
* **Headers**: `Authorization: Bearer <CHILD_JWT_TOKEN>`

#### Complete Response (Active Policies Enforced)
```json
{
  "meta": {
    "status": 200,
    "message": "Active child policies retrieved successfully."
  },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "isDeviceLocked": true,
    "deviceLockedAt": "2026-10-27T18:00:00.000Z",
    "deviceLockReason": "Bedtime lock - study hours",
    "blockedPackages": [
      "com.zhiliaoapp.musically",
      "com.instagram.android",
      "com.roblox.client"
    ],
    "totalBlocked": 3,
    "message": "Active child policies retrieved successfully."
  }
}
```

#### Complete Response (Clean Slate — Device Unlocked, No Apps Blocked)
```json
{
  "meta": {
    "status": 200,
    "message": "Active child policies retrieved successfully."
  },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "isDeviceLocked": false,
    "deviceLockedAt": null,
    "deviceLockReason": null,
    "blockedPackages": [],
    "totalBlocked": 0,
    "message": "Active child policies retrieved successfully."
  }
}
```

---

### 3. Complete Child 360° Profile (`GET /api/v1/child/:childId`)
Used by the **Parent App** to fetch the child's entire profile in one single request: bio, device hardware, battery level, live telemetry, permissions, and all installed & blocked apps.

* **Method**: `GET`
* **Path**: `/api/v1/child/:childId`
* **Headers**: `Authorization: Bearer <PARENT_JWT_TOKEN>`
* **Success Response (HTTP 200)**:
  ```json
  {
    "meta": {
      "status": 200,
      "message": "success"
    },
    "data": {
      "id": "c8d2e3f4-5678-4321-9876-abcdef012345",
      "name": "Hamza Shoaib",
      "dob": "2015-06-12",
      "gender": "male",
      "image": "/uploads/child_photo.jpg",
      "isLinked": true,
      "battery": {
        "level": 82,
        "isCharging": false
      },
      "deviceProfile": {
        "os": "Android",
        "osVersion": "14",
        "manufacturer": "Samsung",
        "model": "Galaxy A54",
        "networkType": "WIFI",
        "wifiSsid": "Home_5G",
        "carrier": "Jazz",
        "isRooted": false,
        "lastCapturedAt": "2026-10-26T11:00:00.000Z"
      },
      "appStats": {
        "totalInstalled": 45,
        "totalBlocked": 2
      },
      "blockedApps": [
        {
          "id": "99fa7123-1111-2222-3333-abcdef012345",
          "packageName": "com.zhiliaoapp.musically",
          "appName": "TikTok",
          "icon": "/uploads/icons/com.zhiliaoapp.musically.png",
          "category": "Social",
          "isBlocked": true,
          "blockedAt": "2026-10-26T10:45:00.000Z"
        }
      ],
      "installedApps": [
        {
          "id": "99fa7123-1111-2222-3333-abcdef012345",
          "packageName": "com.zhiliaoapp.musically",
          "appName": "TikTok",
          "icon": "/uploads/icons/com.zhiliaoapp.musically.png",
          "category": "Social",
          "isBlocked": true,
          "blockedAt": "2026-10-26T10:45:00.000Z"
        },
        {
          "id": "77fa7123-1111-2222-3333-abcdef012345",
          "packageName": "com.whatsapp",
          "appName": "WhatsApp",
          "icon": "/uploads/icons/com.whatsapp.png",
          "category": "Communication",
          "isBlocked": false,
          "blockedAt": null
        }
      ],
      "message": "Child information retrieved successfully."
    }
  }
  ```

---

### 4. Dedicated Child Policies Read (`GET /api/v1/child/:childId/policies`)
Used by the **Parent App** (or parent dashboard) to inspect the exact active enforcement policy configuration for a specific child device without loading the heavier full app catalog.

* **Method**: `GET`
* **Path**: `/api/v1/child/:childId/policies`
* **Headers**: `Authorization: Bearer <PARENT_JWT_TOKEN>`

#### Complete Response (HTTP 200 OK)
```json
{
  "meta": {
    "status": 200,
    "message": "Active child policies retrieved successfully."
  },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "isDeviceLocked": true,
    "deviceLockedAt": "2026-10-27T18:00:00.000Z",
    "deviceLockReason": "Bedtime lock - study hours",
    "blockedPackages": [
      "com.zhiliaoapp.musically",
      "com.instagram.android",
      "com.roblox.client"
    ],
    "totalBlocked": 3,
    "message": "Active child policies retrieved successfully."
  }
}
```

#### Policies Response Field Dictionary

| JSON Field | Type | Description | Example Value |
| :--- | :--- | :--- | :--- |
| `meta.status` | `number` | Standardized HTTP status code. | `200` |
| `meta.message` | `string` | Top-level status / response descriptor. | `"Active child policies retrieved successfully."` |
| `data.childId` | `string (UUID)` | Unique identifier of the child account/device. | `"c8d2e3f4-5678-4321-9876-abcdef012345"` |
| `data.isDeviceLocked` | `boolean` | **Master Device Lock State**: `true` if parent has remotely locked child's phone; `false` otherwise. | `true` |
| `data.deviceLockedAt` | `string (ISO 8601) \| null` | Timestamp when the remote device lock was activated (`null` if unlocked). | `"2026-10-27T18:00:00.000Z"` |
| `data.deviceLockReason` | `string \| null` | Optional custom reason displayed on child's native lock screen overlay (`null` if unlocked). | `"Bedtime lock - study hours"` |
| `data.blockedPackages` | `string[]` | **Enforcement Array**: List of Android package names that the native `AccessibilityService` must actively block. | `["com.instagram.android", "com.roblox.client"]` |
| `data.totalBlocked` | `number` | Convenience counter of active blocked packages in `blockedPackages`. | `2` |
| `data.message` | `string` | Service execution confirmation message. | `"Active child policies retrieved successfully."` |

---

### 5. List Child Installed Apps with Icons (`GET /api/v1/apps/:childId`)

- **HTTP Method**: `GET`
- **URL**: `/api/v1/apps/:childId`
- **Auth**: `Bearer <parent_jwt_token>` (Parent role required)
- **Description**: Retrieves the complete inventory of active applications reported by the child's device, enriched with server-cached icon paths (`icon` and `iconUrl`).

#### Request Headers
```http
GET /api/v1/apps/c8d2e3f4-5678-4321-9876-abcdef012345 HTTP/1.1
Host: api.scudokid.com
Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### Response (HTTP 200 OK)
```json
{
  "meta": {
    "status": 200,
    "message": "Installed apps retrieved successfully."
  },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "total": 2,
    "apps": [
      {
        "id": "1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed",
        "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
        "packageName": "com.whatsapp",
        "appName": "WhatsApp",
        "versionName": "2.24.18.77",
        "versionCode": 241877,
        "icon": "/uploads/icons/com.whatsapp.png",
        "iconUrl": "/uploads/icons/com.whatsapp.png",
        "category": "Communication",
        "isSystemApp": false,
        "isBlocked": false,
        "blockedAt": null,
        "installedAt": "2026-09-01T12:00:00.000Z",
        "lastSeenAt": "2026-10-28T20:00:00.000Z",
        "uninstalledAt": null,
        "createdAt": "2026-09-20T10:00:00.000Z",
        "updatedAt": "2026-10-28T20:00:00.000Z"
      },
      {
        "id": "2c8e7acf-ccfe-4c3e-8c6e-bc9efcce5cfe",
        "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
        "packageName": "com.instagram.android",
        "appName": "Instagram",
        "versionName": "352.0.0.44.110",
        "versionCode": 3520044,
        "icon": "/uploads/icons/com.instagram.android.png",
        "iconUrl": "/uploads/icons/com.instagram.android.png",
        "category": "Social",
        "isSystemApp": false,
        "isBlocked": true,
        "blockedAt": "2026-10-28T21:30:00.000Z",
        "installedAt": "2026-09-10T08:15:00.000Z",
        "lastSeenAt": "2026-10-28T20:00:00.000Z",
        "uninstalledAt": null,
        "createdAt": "2026-09-20T10:00:00.000Z",
        "updatedAt": "2026-10-28T21:30:00.000Z"
      }
    ],
    "message": "Installed apps retrieved successfully."
  }
}
```

#### Installed Apps Response Field Dictionary

| Field | Type | Description | Example |
| :--- | :--- | :--- | :--- |
| `packageName` | `string` | Unique OS application bundle/package identifier. | `"com.whatsapp"` |
| `appName` | `string` | Human-readable application title. | `"WhatsApp"` |
| `icon` | `string \| null` | Server relative path or remote CDN URL for the application icon. | `"/uploads/icons/com.whatsapp.png"` |
| `iconUrl` | `string \| null` | Direct public URL path to download or render the app icon image. | `"/uploads/icons/com.whatsapp.png"` |
| `category` | `string \| null` | Application store category (e.g. Social, Games, Productivity). | `"Communication"` |
| `isSystemApp` | `boolean` | `true` if pre-installed Android OEM system package; `false` for user apps. | `false` |
| `isBlocked` | `boolean` | Active parental block flag. If `true`, the child device cannot open this app. | `false` |
| `blockedAt` | `string (ISO 8601) \| null` | Timestamp when the parent last blocked the app (`null` if allowed). | `"2026-10-28T21:30:00.000Z"` |

> [!TIP]
> **Displaying Icons in Parent UI / Mobile App:**
> Prefix the `icon` or `iconUrl` with your backend server base origin (e.g., `http://localhost:5000` or `https://api.scudokid.com`):
> ```javascript
> const fullIconUrl = app.iconUrl.startsWith('http') 
>   ? app.iconUrl 
>   : `${SERVER_URL}${app.iconUrl}`;
> ```

---

## 4. Real-Time WebSocket & Socket.IO Specifications

When the child app is awake and connected to the backend WebSocket server:

| Direction | Event Name | Payload | Description |
| :--- | :--- | :--- | :--- |
| **Server ➔ Child** | `device:app_blocked` | `{ packageName, appName, isBlocked: true, timestamp }` | Dispatched immediately when parent blocks an app. |
| **Server ➔ Child** | `device:app_unblocked` | `{ packageName, appName, isBlocked: false, timestamp }` | Dispatched immediately when parent unblocks an app. |
| **Child ➔ Server** | `app:block_synced` | `{ packageName, isBlocked }` | **Child ACK**: Emitted by child after writing to native local storage. |
| **Server ➔ Parent** | `device:app_block_acknowledged` | `{ childId, childName, packageName, isBlocked, timestamp }` | Server notifies parent dashboard that child device applied the block. |

---

## 5. React Native Child App Implementation

### Step 1: Local Policy Cache Storage (`policyStorage.ts`)
Create a persistent native-compatible storage wrapper using `MMKV` or `AsyncStorage`:

```typescript
// src/services/policyStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules } from 'react-native';

const STORAGE_KEY = '@scudokid_blocked_packages';

export const PolicyStorage = {
  /**
   * Retrieves all currently blocked package names as a Set for O(1) lookups.
   */
  async getBlockedPackages(): Promise<Set<string>> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY);
      const list: string[] = raw ? JSON.parse(raw) : [];
      return new Set(list);
    } catch {
      return new Set();
    }
  },

  /**
   * Updates or removes a blocked package. Also notifies Android native module.
   */
  async setAppBlocked(packageName: string, isBlocked: boolean): Promise<void> {
    const set = await this.getBlockedPackages();
    if (isBlocked) {
      set.add(packageName);
    } else {
      set.delete(packageName);
    }

    const array = Array.from(set);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(array));

    // Notify native Android Accessibility/Overlay service to reload its memory cache
    if (NativeModules.AppBlockerBridge?.syncBlockedList) {
      NativeModules.AppBlockerBridge.syncBlockedList(array);
    }
  },

  /**
   * Overwrites the complete list (used during boot reconciliation).
   */
  async syncAll(blockedPackages: string[]): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(blockedPackages));
    if (NativeModules.AppBlockerBridge?.syncBlockedList) {
      NativeModules.AppBlockerBridge.syncBlockedList(blockedPackages);
    }
  },
};
```

---

### Step 2: Headless Background FCM Receiver (`index.js`)
In your root `index.js`, register the background push handler. This runs **even when the screen is locked and the app is closed**:

```javascript
// index.js (Must be at the top level of your project)
import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';
import { PolicyStorage } from './src/services/policyStorage';

// 1. Headless Background Task — Runs in Doze mode when screen is off
messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  console.log('[FCM Background] Push received while app closed/locked:', remoteMessage);

  const type = remoteMessage.data?.type;
  if (type === 'BLOCK_APP' || type === 'UNBLOCK_APP') {
    try {
      const payload = JSON.parse(remoteMessage.data.payload);
      const { packageName, isBlocked } = payload;

      console.log(`[FCM Background] Applying remote rule: ${packageName} -> blocked: ${isBlocked}`);
      await PolicyStorage.setAppBlocked(packageName, Boolean(isBlocked));
    } catch (err) {
      console.error('[FCM Background] Failed to parse block payload:', err);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
```

---

### Step 3: Startup Policy Reconciler Hook (`useAppPolicies.ts`)
Runs when the child app opens or when network connectivity is restored:

```typescript
// src/hooks/useAppPolicies.ts
import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { PolicyStorage } from '../services/policyStorage';

const BASE_URL = 'https://api.scudokid.com/api/v1';

export function useAppPolicies(childJwtToken: string | null) {
  const fetchAndSyncPolicies = async () => {
    if (!childJwtToken) return;

    try {
      const response = await fetch(`${BASE_URL}/child/policies`, {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${childJwtToken}`,
          'Content-Type': 'application/json',
        },
      });

      if (response.ok) {
        const json = await response.json();
        const blockedList: string[] = json.data?.blockedPackages || [];
        await PolicyStorage.syncAll(blockedList);
        console.log('[Policies] Reconciled blocked apps from server:', blockedList);
      }
    } catch (error) {
      console.warn('[Policies] Startup policy fetch failed (offline?):', error);
    }
  };

  useEffect(() => {
    // 1. Sync on component mount
    fetchAndSyncPolicies();

    // 2. Sync whenever app comes back to foreground
    const handleAppStateChange = (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        fetchAndSyncPolicies();
      }
    };

    const sub = AppState.addEventListener('change', handleAppStateChange);
    return () => sub.remove();
  }, [childJwtToken]);
}
```

---

### Step 4: Live Socket.IO Listener Hook (`useSocketBlocker.ts`)
Listens for live instant block commands while the app is running in foreground:

```typescript
// src/hooks/useSocketBlocker.ts
import { useEffect } from 'react';
import { Socket } from 'socket.io-client';
import { PolicyStorage } from '../services/policyStorage';

export function useSocketBlocker(socket: Socket | null) {
  useEffect(() => {
    if (!socket) return;

    // 1. Remote Block Event
    const handleBlock = async (data: { packageName: string; isBlocked: boolean }) => {
      console.log('[Socket] Received live block rule:', data);
      await PolicyStorage.setAppBlocked(data.packageName, true);

      // Send ACK back to backend so parent sees "Applied on device"
      socket.emit('app:block_synced', {
        packageName: data.packageName,
        isBlocked: true,
      });
    };

    // 2. Remote Unblock Event
    const handleUnblock = async (data: { packageName: string; isBlocked: boolean }) => {
      console.log('[Socket] Received live unblock rule:', data);
      await PolicyStorage.setAppBlocked(data.packageName, false);

      // Send ACK back
      socket.emit('app:block_synced', {
        packageName: data.packageName,
        isBlocked: false,
      });
    };

    socket.on('device:app_blocked', handleBlock);
    socket.on('device:app_unblocked', handleUnblock);

    return () => {
      socket.off('device:app_blocked', handleBlock);
      socket.off('device:app_unblocked', handleUnblock);
    };
  }, [socket]);
}
```

---

## 6. Android Native Enforcement Layer (Kotlin)

To intercept and block apps on Android even before the child taps anything, use an **Android Accessibility Service**.

### 6.1 Native Accessibility Service (`AppBlockerAccessibilityService.kt`)
Place in `android/app/src/main/java/com/scudokid/child/AppBlockerAccessibilityService.kt`:

```kotlin
package com.scudokid.child

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.view.accessibility.AccessibilityEvent
import org.json.JSONArray

class AppBlockerAccessibilityService : AccessibilityService() {

    private val PREFS_NAME = "ScudoKidBlockedPrefs"
    private val KEY_BLOCKED = "blocked_packages"

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null || event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            return
        }

        val packageName = event.packageName?.toString() ?: return

        // Ignore ScudoKid itself and standard Android Launcher
        if (packageName == applicationContext.packageName || packageName == "com.android.launcher") {
            return
        }

        if (isPackageBlocked(packageName)) {
            // Immediately navigate Home or display Full Screen Overlay
            performGlobalAction(GLOBAL_ACTION_BACK)

            val lockIntent = Intent(this, BlockedActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("BLOCKED_PACKAGE", packageName)
            }
            startActivity(lockIntent)
        }
    }

    private fun isPackageBlocked(packageName: String): Boolean {
        val prefs: SharedPreferences = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val jsonString = prefs.getString(KEY_BLOCKED, "[]") ?: "[]"
        val array = JSONArray(jsonString)

        for (i in 0 until array.length()) {
            if (array.getString(i) == packageName) {
                return true
            }
        }
        return false
    }

    override fun onInterrupt() {}
}
```

---

### 6.2 Full-Screen Blocker Overlay (`BlockedActivity.kt`)
Place in `android/app/src/main/java/com/scudokid/child/BlockedActivity.kt`:

```kotlin
package com.scudokid.child

import android.app.Activity
import android.os.Bundle
import android.widget.Button
import android.widget.TextView

class BlockedActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_blocked)

        val packageName = intent.getStringExtra("BLOCKED_PACKAGE") ?: "This App"

        val messageView = findViewById<TextView>(R.id.tv_blocked_message)
        messageView.text = "Access to $packageName has been restricted by your parent."

        findViewById<Button>(R.id.btn_close).setOnClickListener {
            finish()
        }
    }

    override fun onBackPressed() {
        // Prevent back press from returning to blocked app
        finish()
    }
}
```

---

### 6.3 AndroidManifest Permissions & Service Setup
Add to `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Allows showing full screen lock overlay -->
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <!-- Allows starting service on phone reboot -->
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />

    <application>
        <!-- Full Screen Lock Screen Activity -->
        <activity
            android:name=".BlockedActivity"
            android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
            android:launchMode="singleTop"
            android:excludeFromRecents="true" />

        <!-- Accessibility Service for Window Interception -->
        <service
            android:name=".AppBlockerAccessibilityService"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>
    </application>
</manifest>
```

---

## 7. Testing & Verification Checklist

- [ ] **Test 1: App Awake in Foreground**
  - Child has app open on screen.
  - Parent hits "Block App" on parent dashboard.
  - Verify Socket event `device:app_blocked` arrives in < 100ms and updates local cache.
- [ ] **Test 2: Phone Locked (Screen Off / Doze Mode)**
  - Lock child phone screen and leave untouched for 2 minutes (Doze Mode).
  - Parent blocks an app via `PATCH /api/v1/apps/:childId/block`.
  - Verify via `adb logcat | grep FCM` that the background handler wakes up CPU and saves package to storage.
  - Unlock phone and open the blocked app: Verify the blocking overlay appears instantly.
- [ ] **Test 3: Phone Powered Completely OFF**
  - Turn off child phone hardware.
  - Parent blocks an app.
  - Turn child phone back on.
  - Verify that upon connecting to Wi-Fi/cellular, either Google Play Services delivers the queued FCM message, or the app calls `GET /api/v1/child/policies` and applies the restriction.
- [ ] **Test 4: Parent 360° Profile Check**
  - Call `GET /api/v1/child/:childId` with parent token.
  - Verify `appStats.totalBlocked` and `blockedApps` array accurately reflect the blocked app.
