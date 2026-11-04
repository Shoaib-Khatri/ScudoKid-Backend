# ScudoKid - Child React Native App Integration Guide
## Battery Level, Charging State & Internet Connectivity (isOnline) Telemetry

This guide explains how to capture and stream real-time device telemetry—**Battery Percentage**, **Charging State**, and **Internet Connectivity (`isOnline`)**—from the **ScudoKid Child React Native Application** to the backend.

---

## 1. Architectural Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                 Child React Native Device                   │
│                                                             │
│   ┌─────────────────────┐       ┌────────────────────────┐  │
│   │ NetInfo Listener    │       │ Battery Broadcast /    │  │
│   │ (Online/Offline)    │       │ react-native-device-info│ │
│   └──────────┬──────────┘       └───────────┬────────────┘  │
│              │                              │               │
│              ▼                              ▼               │
│   ┌──────────────────────────────────────────────────────┐  │
│   │               Telemetry Reporter Module              │  │
│   │  (Debounces pings, detects changes, emits payload)   │  │
│   └──────────────────────────┬───────────────────────────┘  │
└──────────────────────────────┼──────────────────────────────┘
                               │
            ┌──────────────────┴──────────────────┐
            │                                     │
      (Primary Channel)                     (REST Fallback)
    WebSocket (Instant)                 HTTP PUT (If socket drops)
    "device:battery"                    PUT /api/v1/device/battery
    "device:connectivity"               PUT /api/v1/device/online-status
            │                                     │
            ▼                                     ▼
┌─────────────────────────────────────────────────────────────┐
│                   ScudoKid Backend Server                   │
│  - Persists battery & online status to Child & DeviceProfile │
│  - Relays live update to Parent room: `user:<parentId>`     │
│  - Fires low-battery alert if <= 15% and not charging       │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. API & Socket Event Reference

### 2.1 WebSockets (Client &rarr; Server)

| Socket Event | Purpose | Payload |
| :--- | :--- | :--- |
| `device:battery` | Emit battery level & charging state changes | `{ batteryLevel: number, isCharging: boolean, powerSource?: string }` |
| `device:connectivity` | Emit network connectivity changes | `{ isOnline: boolean, networkType?: string, wifiSsid?: string }` |

### 2.2 REST Endpoints (Child JWT Required)

| Endpoint | Method | Body Payload | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/device/battery` | `PUT` | `{ "batteryLevel": 42, "isCharging": false, "powerSource": "battery" }` | Updates battery percentage and charging state |
| `/api/v1/device/online-status` | `PUT` | `{ "isOnline": true, "networkType": "WIFI", "wifiSsid": "Home_5G" }` | Updates device online state and Wi-Fi SSID |

---

## 3. Required Dependencies

Install the official community packages for device telemetry and network monitoring:

```bash
npm install @react-native-community/netinfo react-native-device-info
```

For iOS:
```bash
cd ios && pod install && cd ..
```

---

## 4. Implementation

### 4.1 Battery & Charging Service (`services/batteryService.ts`)

```typescript
import DeviceInfo from "react-native-device-info";
import { socket } from "./socket";
import { apiClient } from "./api";

interface BatteryState {
  level: number;
  isCharging: boolean;
  powerSource: string;
}

let lastReportedLevel: number | null = null;
let lastReportedCharging: boolean | null = null;

export const getDeviceBatteryState = async (): Promise<BatteryState> => {
  const rawLevel = await DeviceInfo.getBatteryLevel();
  // getBatteryLevel() returns a float between 0.0 and 1.0 (or -1 if unavailable)
  const level = rawLevel >= 0 ? Math.round(rawLevel * 100) : 100;
  const isCharging = await DeviceInfo.isBatteryCharging();
  const powerSource = await DeviceInfo.getPowerState().then(
    (state) => state.batteryState || (isCharging ? "ac" : "battery")
  );

  return { level, isCharging, powerSource };
};

/**
 * Reports battery status to the backend.
 * Uses WebSocket if connected; falls back to HTTP REST.
 */
export const reportBatteryStatus = async (force = false) => {
  try {
    const { level, isCharging, powerSource } = await getDeviceBatteryState();

    // Debounce: only emit if level changed by >= 1% or charging state toggled (unless forced)
    if (
      !force &&
      lastReportedLevel === level &&
      lastReportedCharging === isCharging
    ) {
      return;
    }

    lastReportedLevel = level;
    lastReportedCharging = isCharging;

    const payload = {
      batteryLevel: level,
      isCharging,
      powerSource,
    };

    // 1. Try WebSocket (Zero latency)
    if (socket && socket.connected) {
      socket.emit("device:battery", payload, (res: any) => {
        if (!res?.success) {
          console.warn("[Battery] Socket emit unacknowledged, falling back to HTTP");
          apiClient.put("/device/battery", payload).catch(() => {});
        }
      });
      return;
    }

    // 2. HTTP Fallback
    await apiClient.put("/device/battery", payload);
  } catch (error) {
    console.error("[Battery] Failed to report battery state:", error);
  }
};

/**
 * Sets up continuous battery level & charging state listeners.
 */
export const subscribeBatteryEvents = () => {
  // Initial report on startup
  reportBatteryStatus(true);

  // Poll or listen for power state changes every 60 seconds
  const interval = setInterval(() => {
    reportBatteryStatus(false);
  }, 60 * 1000);

  return () => clearInterval(interval);
};
```

---

### 4.2 Network Connectivity Service (`services/connectivityService.ts`)

```typescript
import NetInfo, { NetInfoState } from "@react-native-community/netinfo";
import { socket } from "./socket";
import { apiClient } from "./api";

let lastIsConnected: boolean | null = null;
let lastSsid: string | null = null;

export const reportConnectivityState = async (state: NetInfoState) => {
  const isOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
  const networkType = state.type?.toUpperCase() || "UNKNOWN";
  const wifiSsid =
    state.type === "wifi" && "details" in state && state.details && "ssid" in state.details
      ? (state.details as any).ssid
      : null;

  // Avoid duplicate pings if connection hasn't changed
  if (lastIsConnected === isOnline && lastSsid === wifiSsid) {
    return;
  }

  lastIsConnected = isOnline;
  lastSsid = wifiSsid;

  const payload = {
    isOnline,
    networkType,
    wifiSsid,
  };

  // 1. WebSocket Channel
  if (socket && socket.connected) {
    socket.emit("device:connectivity", payload);
    return;
  }

  // 2. HTTP REST Fallback (only possible if online)
  if (isOnline) {
    try {
      await apiClient.put("/device/online-status", payload);
    } catch (err) {
      console.warn("[Connectivity] Failed to sync online status via HTTP:", err);
    }
  }
};

export const subscribeConnectivityEvents = () => {
  // Initial check
  NetInfo.fetch().then((state) => reportConnectivityState(state));

  // Listen to network transitions (e.g. Wi-Fi <-> Cellular <-> Offline)
  const unsubscribe = NetInfo.addEventListener((state) => {
    reportConnectivityState(state);
  });

  return unsubscribe;
};
```

---

### 4.3 App Lifecycle & Socket Integration (`hooks/useDeviceStatusSync.ts`)

Wire both telemetry services into the root component so they start as soon as the child logs in or the app boots:

```typescript
import { useEffect } from "react";
import { AppState, AppStateStatus } from "react-native";
import { subscribeBatteryEvents, reportBatteryStatus } from "../services/batteryService";
import { subscribeConnectivityEvents } from "../services/connectivityService";
import { socket } from "../services/socket";

export const useDeviceStatusSync = (childToken?: string) => {
  useEffect(() => {
    if (!childToken) return;

    // 1. Subscribe to NetInfo network changes
    const unsubscribeNet = subscribeConnectivityEvents();

    // 2. Subscribe to battery changes
    const unsubscribeBattery = subscribeBatteryEvents();

    // 3. Immediately report battery upon socket reconnect
    const handleSocketConnect = () => {
      console.log("[Socket] Connected -> Reporting fresh battery & status");
      reportBatteryStatus(true);
    };

    socket?.on("connect", handleSocketConnect);

    // 4. Force report when child unlocks phone or app enters foreground
    const handleAppStateChange = (nextAppState: AppStateStatus) => {
      if (nextAppState === "active") {
        reportBatteryStatus(true);
      }
    };

    const appStateSub = AppState.addEventListener("change", handleAppStateChange);

    return () => {
      unsubscribeNet();
      unsubscribeBattery();
      socket?.off("connect", handleSocketConnect);
      appStateSub.remove();
    };
  }, [childToken]);
};
```

---

## 5. Android Native BroadcastReceiver (Background Telemetry)

For background monitoring when the phone screen is off or the app is closed, Android uses a `BroadcastReceiver` registered in `AndroidManifest.xml` or via a Foreground Service:

### 5.1 Android Manifest Permissions (`android/app/src/main/AndroidManifest.xml`)

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <!-- Internet & Network State -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.ACCESS_WIFI_STATE" />

    <!-- Battery Status Monitoring -->
    <uses-permission android:name="android.permission.BATTERY_STATS" />

    <application ...>
        <!-- Native Battery Receiver -->
        <receiver
            android:name=".receivers.BatteryLevelReceiver"
            android:exported="true">
            <intent-filter>
                <action android:name="android.intent.action.BATTERY_LOW" />
                <action android:name="android.intent.action.BATTERY_OKAY" />
                <action android:name="android.intent.action.ACTION_POWER_CONNECTED" />
                <action android:name="android.intent.action.ACTION_POWER_DISCONNECTED" />
            </intent-filter>
        </receiver>
    </application>
</manifest>
```

### 5.2 Java Battery Broadcast Receiver (`BatteryLevelReceiver.java`)

```java
package com.scudokid.receivers;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.BatteryManager;
import com.scudokid.services.TelemetrySyncWorker;

public class BatteryLevelReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        if (action == null) return;

        int status = intent.getIntExtra(BatteryManager.EXTRA_STATUS, -1);
        boolean isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING ||
                             status == BatteryManager.BATTERY_STATUS_FULL;

        int level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
        int scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
        int batteryPct = (int) ((level / (float) scale) * 100);

        // Schedule high-priority WorkManager task to send HTTP PUT to /device/battery
        TelemetrySyncWorker.enqueueBatterySync(context, batteryPct, isCharging);
    }
}
```

---

## 6. Battery Optimization Recommendations

1. **Thresholding**: Only emit socket events when:
   - Battery changes by &ge; 1% (or &ge; 2% in battery saver mode).
   - Charger is plugged in or unplugged.
   - Screen turns on (`ACTION_USER_PRESENT`).
2. **Offline Queuing**: If the phone loses connectivity, save the latest battery and timestamp to `AsyncStorage`. Send the updated status immediately upon network reconnection.
3. **Low Battery Safety Threshold**: When battery is &le; 15%, the backend automatically flags `isLowBattery: true` and dispatches `parent:child_low_battery_alert` to the parent app.

