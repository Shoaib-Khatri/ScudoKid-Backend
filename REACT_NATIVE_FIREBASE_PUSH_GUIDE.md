# React Native Child App — Firebase Push Notifications & Remote Commands Integration Guide

> **Package Name**: `com.scudokid.child`  
> **Firebase Project**: `scudokid` (Project Number: `386073623582`)  
> **Backend Base URL**: `/api/v1/device`  
> **Target Platform**: React Native (Android & iOS)

---

## Table of Contents
1. [Dual-Endpoint Architecture: Which Endpoint to Use When](#1-dual-endpoint-architecture-which-endpoint-to-use-when)
2. [Token Sending Flow Diagrams](#2-token-sending-flow-diagrams)
3. [Step 1: Install Dependencies](#step-1-install-dependencies)
4. [Step 2: Android Native Configuration](#step-2-android-native-configuration)
   - [2.1 Place `google-services.json`](#21-place-google-servicesjson)
   - [2.2 Project-level `android/build.gradle`](#22-project-level-androidbuildgradle)
   - [2.3 App-level `android/app/build.gradle`](#23-app-level-androidappbuildgradle)
   - [2.4 Permissions in `AndroidManifest.xml`](#24-permissions-in-androidmanifestxml)
5. [Step 3: iOS Configuration (Optional)](#step-3-ios-configuration-optional)
6. [Step 4: Create the FCM & Device Service (`src/services/fcm.service.ts`)](#step-4-create-the-fcm--device-service-srcservicesfcmservicets)
7. [Step 5: Background Handler in `index.js`](#step-5-background-handler-in-indexjs)
8. [Step 6: Complete Integration in `App.tsx`](#step-6-complete-integration-in-apptsx)
9. [Step 7: Supported Remote Commands from Parents](#step-7-supported-remote-commands-from-parents)
10. [Testing & Verification Checklist](#testing--verification-checklist)

---

## 1. Dual-Endpoint Architecture: Which Endpoint to Use When

The ScudoKid Backend supports **two complementary endpoints** to give mobile developers maximum performance and battery efficiency:

| Endpoint | When to Use | Payload Sent | Why Use It? |
| :--- | :--- | :--- | :--- |
| **`POST /api/v1/device/fcm-token`** | **Dynamic Token Rotation (`onTokenRefresh`)** | Tiny 1-field JSON:<br>`{ "fcmToken": "..." }` | **Ultra-Fast & Battery Efficient**: When Firebase rotates the token in the background, you do **not** need to read RAM, storage, battery, or permissions. Takes ~10ms. |
| **`POST /api/v1/device/profile`** | **Initial Device Pairing & Periodic Heartbeats** | Full hardware profile:<br>`{ "fcmToken": "...", "batteryLevel": 85, "os": "Android", ... }` | **Single Network Trip**: On first launch after pairing, sends hardware specs, permission snapshots, and FCM token together in one call. |

---

## 2. Token Sending Flow Diagrams

### Flow A: Initial Device Pairing & Setup
```
Child App                                                ScudoKid Backend
   │                                                             │
   │── 1. Scans QR / Enters code ──► /pairing/confirm           │
   │◄── 2. Returns Child JWT Token ──────────────────────────────│
   │                                                             │
   │── 3. Calls messaging().getToken()                           │
   │      (Receives FCM token: "c8x_xyz...")                     │
   │                                                             │
   │── 4. Gathers Device Stats (RAM, Battery, OS, Perms)         │
   │                                                             │
   │── 5. POST /api/v1/device/profile ──────────────────────────►│
   │      Headers: Bearer <Child_JWT>                            │ Stores Full Profile +
   │      Body: { "fcmToken": "c8x_...", "batteryLevel": 90, ...}│ fcmToken in DB
   │◄── 6. 201 Created ──────────────────────────────────────────│
```

---

### Flow B: Background Token Rotation (`onTokenRefresh`)
```
Child App                                                ScudoKid Backend
   │                                                             │
   │── 1. Google Firebase rotates token:                         │
   │      messaging().onTokenRefresh(newToken)                   │
   │                                                             │
   │── 2. POST /api/v1/device/fcm-token ────────────────────────►│
   │      Headers: Bearer <Child_JWT>                            │ Updates ONLY fcmToken
   │      Body: { "fcmToken": "new_c8x_xyz..." }                 │ in device_profiles table
   │◄── 3. 200 OK ───────────────────────────────────────────────│
```

---

## Step 1: Install Dependencies

In your React Native Child App project root:

```bash
# Core Firebase App and Messaging modules
npm install @react-native-firebase/app @react-native-firebase/messaging

# Recommended for rich notification banners when the app is in the foreground
npm install @notifee/react-native
```

*(If using Yarn)*:
```bash
yarn add @react-native-firebase/app @react-native-firebase/messaging @notifee/react-native
```

---

## Step 2: Android Native Configuration

### 2.1 Place `google-services.json`
Copy your downloaded `google-services.json` into:
```
your-react-native-app/
  └── android/
      └── app/
          └── google-services.json   <--- Place here!
```

> [!IMPORTANT]
> Verify that `package_name` inside `google-services.json` is:
> `"package_name": "com.scudokid.child"`  
> Make sure `applicationId` in `android/app/build.gradle` matches `com.scudokid.child`.

---

### 2.2 Project-level `android/build.gradle`
Open `android/build.gradle` and add the Google Services classpath inside `dependencies`:

```groovy
buildscript {
    dependencies {
        // ... existing dependencies
        classpath("com.google.gms:google-services:4.4.2")
    }
}
```

---

### 2.3 App-level `android/app/build.gradle`
Open `android/app/build.gradle` and apply the Google Services plugin:

```groovy
apply plugin: "com.android.application"
apply plugin: "com.google.gms.google-services" // <--- Place near top
```

---

### 2.4 Permissions in `AndroidManifest.xml`
Open `android/app/src/main/AndroidManifest.xml` and ensure the following permissions are present:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    package="com.scudokid.child">

    <!-- Push Notification permission (Required for Android 13+) -->
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />
    <uses-permission android:name="android.permission.VIBRATE" />
    <uses-permission android:name="android.permission.WAKE_LOCK" />

    <application
        android:name=".MainApplication"
        android:label="@string/app_name"
        android:icon="@mipmap/ic_launcher"
        android:allowBackup="false"
        android:theme="@style/AppTheme">

        <!-- Default notification channel for Android 8.0+ -->
        <meta-data
            android:name="com.google.firebase.messaging.default_notification_channel_id"
            android:value="scudokid_alerts" />

        <activity
            android:name=".MainActivity"
            android:launchMode="singleTop"
            android:exported="true">
            <intent-filter>
                <action android:name="FLUTTER_NOTIFICATION_CLICK" />
                <category android:name="android.intent.category.DEFAULT" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
```

---

## Step 3: iOS Configuration (Optional)

1. Upload your Apple Developer APNs Auth Key (`.p8`) to the **Firebase Console** $\rightarrow$ **Project Settings** $\rightarrow$ **Cloud Messaging**.
2. Run CocoaPods:
   ```bash
   cd ios && pod install && cd ..
   ```
3. In Xcode, enable **Push Notifications** and **Background Modes** (*Remote notifications* and *Background fetch*) under **Signing & Capabilities**.

---

## Step 4: Create the FCM & Device Service (`src/services/fcm.service.ts`)

Create a complete service handling **both endpoints**:

```ts
import messaging from '@react-native-firebase/messaging';
import { PermissionsAndroid, Platform } from 'react-native';
import notifee, { AndroidImportance } from '@notifee/react-native';

const BACKEND_API_URL = 'http://YOUR_SERVER_IP_OR_DOMAIN:5000/api/v1';

/**
 * 1. Request notification permissions (Handles Android 13+ and iOS)
 */
export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'android') {
    if (Platform.Version >= 33) {
      const granted = await PermissionsAndroid.request(
        PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS,
      );
      return granted === PermissionsAndroid.RESULTS.GRANTED;
    }
    return true;
  }

  // iOS Permission Request
  const authStatus = await messaging().requestPermission();
  return (
    authStatus === messaging.AuthorizationStatus.AUTHORIZED ||
    authStatus === messaging.AuthorizationStatus.PROVISIONAL
  );
}

/**
 * 2. ENDPOINT 1: Dedicated Fast Token Update (For onTokenRefresh)
 * POST /api/v1/device/fcm-token
 */
export async function sendFcmTokenOnly(
  childAuthToken: string,
  fcmToken: string,
): Promise<boolean> {
  try {
    const response = await fetch(`${BACKEND_API_URL}/device/fcm-token`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${childAuthToken}`,
      },
      body: JSON.stringify({ fcmToken }),
    });

    if (!response.ok) {
      console.warn('[FCM] Failed to update token:', await response.text());
      return false;
    }

    console.log('[FCM] Token updated via /device/fcm-token successfully');
    return true;
  } catch (error) {
    console.error('[FCM] Error calling /device/fcm-token:', error);
    return false;
  }
}

/**
 * 3. ENDPOINT 2: Combined Initial Setup / Full Profile Sync
 * POST /api/v1/device/profile
 */
export async function uploadFullProfileWithFcm(
  childAuthToken: string,
  fcmToken: string,
  hardwareInfo: Record<string, any> = {},
): Promise<boolean> {
  try {
    const payload = {
      fcmToken, // <--- Sent alongside hardware stats
      os: Platform.OS,
      osVersion: String(Platform.Version),
      ...hardwareInfo,
    };

    const response = await fetch(`${BACKEND_API_URL}/device/profile`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${childAuthToken}`,
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      console.warn('[Profile] Failed to upload profile with FCM token:', await response.text());
      return false;
    }

    console.log('[Profile] Full profile + FCM token uploaded successfully');
    return true;
  } catch (error) {
    console.error('[Profile] Error uploading full profile:', error);
    return false;
  }
}

/**
 * 4. Setup Android Notification Channels
 */
export async function setupNotificationChannels(): Promise<void> {
  if (Platform.OS === 'android') {
    await notifee.createChannel({
      id: 'scudokid_alerts',
      name: 'Parent Alerts & Notifications',
      importance: AndroidImportance.HIGH,
      sound: 'default',
      vibration: true,
    });
  }
}

/**
 * 5. Display a foreground notification banner using Notifee
 */
export async function displayForegroundNotification(
  title: string,
  body: string,
  data?: Record<string, any>,
) {
  await notifee.displayNotification({
    title: title || 'ScudoKid Alert',
    body: body || '',
    data,
    android: {
      channelId: 'scudokid_alerts',
      importance: AndroidImportance.HIGH,
      pressAction: { id: 'default' },
    },
  });
}
```

---

## Step 5: Background Handler in `index.js`

> [!IMPORTANT]
> The background handler **MUST** be placed in your root `index.js` file **outside of any React component lifecycle** so it executes even when the app is completely closed.

Open your root `index.js`:

```javascript
import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';
import messaging from '@react-native-firebase/messaging';

// ─── Background / Killed State Remote Command Handler ────────────────────────
messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  console.log('[FCM Background] Message received in background/killed state:', remoteMessage);

  const { data } = remoteMessage;

  if (data?.type) {
    const commandType = data.type;
    const payload = data.payload ? JSON.parse(data.payload) : {};

    console.log(`[Remote Command Received]: ${commandType}`, payload);

    switch (commandType) {
      case 'DEVICE_LOCK':
        // Execute remote screen lock
        console.log('Lock device for minutes:', payload.durationMinutes);
        break;

      case 'REQUEST_LOCATION_UPDATE':
        // Immediate GPS query requested by parent
        console.log('Query GPS coordinates and send ping to backend');
        break;

      case 'BLOCK_PACKAGE':
        // Block package in accessibility service
        console.log('Block package:', payload.packageName);
        break;

      default:
        console.log('Unhandled command type:', commandType);
    }
  }
});

AppRegistry.registerComponent(appName, () => App);
```

---

## Step 6: Complete Integration in `App.tsx`

In `App.tsx`, wire both the initial full profile sync and the lightweight token rotation listener:

```tsx
import React, { useEffect } from 'react';
import messaging from '@react-native-firebase/messaging';
import {
  requestNotificationPermission,
  sendFcmTokenOnly,
  uploadFullProfileWithFcm,
  setupNotificationChannels,
  displayForegroundNotification,
} from './src/services/fcm.service';

export default function App() {
  // Retrieve this from your AsyncStorage, Redux, or Auth Context
  const childJwtToken = 'YOUR_STORED_CHILD_JWT_TOKEN';
  const isNewlyPaired = true; // Toggle based on your onboarding state

  useEffect(() => {
    async function initializePush() {
      // 1. Request OS notification permission
      const hasPermission = await requestNotificationPermission();
      if (!hasPermission) {
        console.warn('Notification permission denied by user');
        return;
      }

      // 2. Setup Android high-importance channel
      await setupNotificationChannels();

      // 3. Get current FCM Token
      const fcmToken = await messaging().getToken();
      console.log('[FCM] Active Device Token:', fcmToken);

      if (childJwtToken && fcmToken) {
        if (isNewlyPaired) {
          // Flow A: Send combined with full hardware profile on initial setup
          await uploadFullProfileWithFcm(childJwtToken, fcmToken, {
            manufacturer: 'Samsung',
            model: 'Galaxy A54',
            batteryLevel: 92,
          });
        } else {
          // Flow B: Lightweight token update
          await sendFcmTokenOnly(childJwtToken, fcmToken);
        }
      }

      // 4. Listen for Token Rotations (uses lightweight /device/fcm-token)
      const unsubscribeTokenRefresh = messaging().onTokenRefresh(async (newToken) => {
        console.log('[FCM] Token refreshed by Google:', newToken);
        if (childJwtToken) {
          await sendFcmTokenOnly(childJwtToken, newToken);
        }
      });

      // 5. Handle Foreground Alerts (App is open on screen)
      const unsubscribeOnMessage = messaging().onMessage(async (remoteMessage) => {
        console.log('[FCM Foreground] Message received:', remoteMessage);

        if (remoteMessage.notification) {
          await displayForegroundNotification(
            remoteMessage.notification.title || 'ScudoKid Alert',
            remoteMessage.notification.body || '',
            remoteMessage.data,
          );
        }
      });

      // 6. Handle notification click when app is opened from background
      const unsubscribeNotificationOpened = messaging().onNotificationOpenedApp((remoteMessage) => {
        console.log('[FCM] App opened from notification:', remoteMessage);
      });

      return () => {
        unsubscribeTokenRefresh();
        unsubscribeOnMessage();
        unsubscribeNotificationOpened();
      };
    }

    initializePush();
  }, [childJwtToken, isNewlyPaired]);

  return (
    // Your Child App UI / Navigation
    <></>
  );
}
```

---

## Step 7: Supported Remote Commands from Parents

| Parent Action | Backend Method | Push Type | Child App Action |
| :--- | :--- | :---: | :--- |
| **"Bedtime Alert"** | `sendNotificationToChild()` | Visible Alert | Shows popup/banner: *"Screen time ends in 5 mins"* |
| **"Lock Phone Now"** | `sendDataPushToChild("DEVICE_LOCK")` | Silent Command | Shows full-screen lock overlay |
| **"Find Location"** | `sendDataPushToChild("REQUEST_LOCATION_UPDATE")` | Silent Command | Queries GPS and sends telemetry ping to backend |
| **"Block TikTok"** | `sendDataPushToChild("BLOCK_PACKAGE")` | Silent Command | Adds package to device blocker list |

---

## Testing & Verification Checklist

- [ ] Run backend test script:
  ```bash
  npx ts-node scratch/send_test_push.ts <DEVICE_FCM_TOKEN>
  ```
- [ ] Test silent command execution:
  ```bash
  npx ts-node scratch/send_test_push.ts <DEVICE_FCM_TOKEN> silent
  ```
- [ ] Verify database record:
  ```sql
  SELECT "childId", "fcmToken", "lastCapturedAt" FROM device_profiles;
  ```
- [ ] Verify both endpoints return HTTP 200/201 in Postman or Metro logs:
  - `POST /api/v1/device/fcm-token`
  - `POST /api/v1/device/profile`
