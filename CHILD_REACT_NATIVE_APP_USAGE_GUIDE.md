# ScudoKid - Child React Native App Integration Guide
## Foreground App Detection & App Usage Telemetry

This guide explains how to implement **Real-Time Currently Open App Detection (Foreground App Tracking)** and **Daily App Usage Telemetry Sync** in the **ScudoKid Child React Native Application** for Android.

---

## 1. Architectural Workflow

```
┌─────────────────────────────────────────────────────────────┐
│                 Child React Native Device                   │
│                                                             │
│   ┌───────────────────────────┐  ┌───────────────────────┐  │
│   │ Android UsageStatsManager │  │ Foreground Service /  │  │
│   │ (Usage Access Permission) │  │ Periodic Background   │  │
│   └─────────────┬─────────────┘  └───────────┬───────────┘  │
│                 │                            │              │
│                 ▼                            ▼              │
│   ┌──────────────────────────────────────────────────────┐  │
│   │             App Usage & Foreground Service           │  │
│   │  - Polls top package (every 2-3 sec when screen on)  │  │
│   │  - Detects app switch, launcher home, or lock screen │  │
│   │  - Aggregates cumulative daily usage seconds         │  │
│   └──────────────────────────┬───────────────────────────┘  │
└──────────────────────────────┼──────────────────────────────┘
                               │
             ┌─────────────────┴─────────────────┐
             │                                   │
      (Real-Time Channel)                (Periodic Telemetry)
    WebSocket (Instant)                 WebSocket / HTTP POST
    "device:app_foreground_changed"     "device:app_usage_synced"
    or POST /apps/foreground            or POST /apps/usage
             │                                   │
             ▼                                   ▼
┌─────────────────────────────────────────────────────────────┐
│                   ScudoKid Backend Server                   │
│  - Records active app in `Child.deviceInfo.currentApp`      │
│  - Stores cumulative screen time in `app_daily_usages`      │
│  - Relays live changes to Parent room: `user:<parentId>`    │
└─────────────────────────────────────────────────────────────┘
```

---

## 2. API & Socket Event Reference

### 2.1 WebSockets (Child &rarr; Server)

All socket emissions require the authenticated child socket (`auth: { token: "Bearer <child_jwt>" }`).

| Socket Event | Purpose | Payload |
| :--- | :--- | :--- |
| `device:app_foreground_changed` | Emitted immediately when child opens, switches, or closes an app | `{ packageName: string \| null, appName?: string, category?: string, openedAt?: string, isClosed?: boolean }` |
| `device:app_usage_synced` | Periodic sync of today's screen time per app | `{ date?: "YYYY-MM-DD", apps: [{ packageName, appName, usageSeconds, launchCount, date? }] }` |

### 2.2 REST Endpoints (Child JWT Required)

| Endpoint | Method | Body Payload | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/apps/foreground` | `POST` | `{ "packageName": "com.instagram.android", "appName": "Instagram", "category": "Social", "isClosed": false }` | Fallback HTTP endpoint for reporting active foreground app |
| `/api/v1/apps/usage` | `POST` | `{ "date": "2026-11-04", "apps": [{ "packageName": "com.instagram.android", "usageSeconds": 1800, "launchCount": 5 }] }` | Fallback HTTP endpoint for daily usage telemetry |

#### Per-App `date` Override & Backfilling History

Each entry in `apps[]` may carry its **own** `date` (`YYYY-MM-DD`), which takes priority over the request-level `date` (which itself falls back to "today" on the server). This lets the child app report usage for more than one calendar day in a single request — for example, backfilling the last 7 days of a specific app's `UsageStatsManager` data the first time usage permission is granted, or catching up after being offline for several days:

```json
{
  "apps": [
    { "packageName": "com.instagram.android", "usageSeconds": 1800, "launchCount": 5, "date": "2026-11-04" },
    { "packageName": "com.instagram.android", "usageSeconds": 2100, "launchCount": 7, "date": "2026-11-03" },
    { "packageName": "com.instagram.android", "usageSeconds": 900,  "launchCount": 2, "date": "2026-11-02" }
  ]
}
```

`Android.UsageStatsManager.INTERVAL_DAILY` buckets (via `queryUsageStats`) map directly to one entry per app per day, so the native module in §4.1 can be extended to iterate the last 7 daily buckets and emit one item per (app, day) pair instead of only "since midnight today".

---

## 3. Android Native Permissions & Setup

To inspect which app is running in the foreground and query cumulative screen time, Android requires the special **Usage Access** permission (`PACKAGE_USAGE_STATS`).

### 3.1 AndroidManifest.xml

Add the permission to `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:tools="http://schemas.android.com/tools">

    <!-- Required for querying foreground app and app usage stats -->
    <uses-permission
        android:name="android.permission.PACKAGE_USAGE_STATS"
        tools:ignore="ProtectedPermissions" />

    <!-- Required for background telemetry sync -->
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />

</manifest>
```

---

## 4. Native Android Module: `UsageStatsModule`

Because Android's `UsageStatsManager` is a system service, create a lightweight native bridge module in your React Native project.

### 4.1 Native Module Java File (`android/app/src/main/java/com/scudokid/UsageStatsModule.java`)

```java
package com.scudokid;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;

import com.facebook.react.bridge.Arguments;
import com.facebook.react.bridge.Promise;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReactContextBaseJavaModule;
import com.facebook.react.bridge.ReactMethod;
import com.facebook.react.bridge.WritableArray;
import com.facebook.react.bridge.WritableMap;

import java.util.Calendar;
import java.util.List;

public class UsageStatsModule extends ReactContextBaseJavaModule {
    private final ReactApplicationContext reactContext;

    public UsageStatsModule(ReactApplicationContext reactContext) {
        super(reactContext);
        this.reactContext = reactContext;
    }

    @Override
    public String getName() {
        return "UsageStatsModule";
    }

    /**
     * Checks if the app has been granted PACKAGE_USAGE_STATS by the user in Settings.
     */
    @ReactMethod
    public void hasUsagePermission(Promise promise) {
        try {
            AppOpsManager appOps = (AppOpsManager) reactContext.getSystemService(Context.APP_OPS_SERVICE);
            int mode = appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                reactContext.getPackageName()
            );
            promise.resolve(mode == AppOpsManager.MODE_ALLOWED);
        } catch (Exception e) {
            promise.reject("ERROR", e.getMessage());
        }
    }

    /**
     * Opens Android System Settings page to allow user/parent to grant Usage Access.
     */
    @ReactMethod
    public void openUsageSettings() {
        Intent intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        reactContext.startActivity(intent);
    }

    /**
     * Returns the package name of the app currently active in the foreground.
     */
    @ReactMethod
    public void getForegroundApp(Promise promise) {
        try {
            UsageStatsManager usm = (UsageStatsManager) reactContext.getSystemService(Context.USAGE_STATS_SERVICE);
            long time = System.currentTimeMillis();
            // Look back over the past 10 seconds for the most recent ACTIVITY_RESUMED event
            UsageEvents usageEvents = usm.queryEvents(time - 10000, time);
            UsageEvents.Event event = new UsageEvents.Event();
            String currentApp = null;

            while (usageEvents.hasNextEvent()) {
                usageEvents.getNextEvent(event);
                if (event.getEventType() == UsageEvents.Event.ACTIVITY_RESUMED) {
                    currentApp = event.getPackageName();
                } else if (event.getEventType() == UsageEvents.Event.ACTIVITY_PAUSED
                        && event.getPackageName().equals(currentApp)) {
                    currentApp = null;
                }
            }

            if (currentApp != null) {
                PackageManager pm = reactContext.getPackageManager();
                String appName = currentApp;
                try {
                    ApplicationInfo ai = pm.getApplicationInfo(currentApp, 0);
                    appName = (String) pm.getApplicationLabel(ai);
                } catch (Exception ignored) {}

                WritableMap result = Arguments.createMap();
                result.putString("packageName", currentApp);
                result.putString("appName", appName);
                promise.resolve(result);
            } else {
                promise.resolve(null);
            }
        } catch (Exception e) {
            promise.reject("ERROR", e.getMessage());
        }
    }

    /**
     * Queries daily app usage stats from 00:00:00 today to the current moment.
     */
    @ReactMethod
    public void getDailyUsageStats(Promise promise) {
        try {
            UsageStatsManager usm = (UsageStatsManager) reactContext.getSystemService(Context.USAGE_STATS_SERVICE);
            PackageManager pm = reactContext.getPackageManager();

            Calendar calendar = Calendar.getInstance();
            calendar.set(Calendar.HOUR_OF_DAY, 0);
            calendar.set(Calendar.MINUTE, 0);
            calendar.set(Calendar.SECOND, 0);
            calendar.set(Calendar.MILLISECOND, 0);
            long startTime = calendar.getTimeInMillis();
            long endTime = System.currentTimeMillis();

            List<UsageStats> stats = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, startTime, endTime);
            WritableArray array = Arguments.createArray();

            if (stats != null) {
                for (UsageStats usage : stats) {
                    long totalTimeSec = usage.getTotalTimeInForeground() / 1000;
                    if (totalTimeSec <= 0) continue;

                    String pkg = usage.getPackageName();
                    String appName = pkg;
                    try {
                        ApplicationInfo ai = pm.getApplicationInfo(pkg, 0);
                        appName = (String) pm.getApplicationLabel(ai);
                    } catch (Exception ignored) {}

                    WritableMap map = Arguments.createMap();
                    map.putString("packageName", pkg);
                    map.putString("appName", appName);
                    map.putInt("usageSeconds", (int) totalTimeSec);
                    array.pushMap(map);
                }
            }

            promise.resolve(array);
        } catch (Exception e) {
            promise.reject("ERROR", e.getMessage());
        }
    }
}
```

### 4.2 Register Package in React Native (`UsageStatsPackage.java`)

```java
package com.scudokid;

import com.facebook.react.ReactPackage;
import com.facebook.react.bridge.NativeModule;
import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.uimanager.ViewManager;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

public class UsageStatsPackage implements ReactPackage {
    @Override
    public List<NativeModule> createNativeModules(ReactApplicationContext reactContext) {
        List<NativeModule> modules = new ArrayList<>();
        modules.add(new UsageStatsModule(reactContext));
        return modules;
    }

    @Override
    public List<ViewManager> createViewManagers(ReactApplicationContext reactContext) {
        return Collections.emptyList();
    }
}
```
Add `new UsageStatsPackage()` to `getPackages()` in your `MainApplication.java`.

---

## 5. React Native Implementation

### 5.1 Native Bridge Interface (`services/usageStatsBridge.ts`)

```typescript
import { NativeModules, Platform } from "react-native";

const { UsageStatsModule } = NativeModules;

export interface ForegroundAppInfo {
  packageName: string;
  appName: string;
}

export interface AppUsageRecord {
  packageName: string;
  appName: string;
  usageSeconds: number;
  launchCount?: number;
}

export const checkUsagePermission = async (): Promise<boolean> => {
  if (Platform.OS !== "android") return false;
  return await UsageStatsModule.hasUsagePermission();
};

export const openUsageSettings = (): void => {
  if (Platform.OS === "android") {
    UsageStatsModule.openUsageSettings();
  }
};

export const getForegroundApp = async (): Promise<ForegroundAppInfo | null> => {
  if (Platform.OS !== "android") return null;
  return await UsageStatsModule.getForegroundApp();
};

export const getDailyUsageStats = async (): Promise<AppUsageRecord[]> => {
  if (Platform.OS !== "android") return [];
  return await UsageStatsModule.getDailyUsageStats();
};
```

---

### 5.2 Foreground App Tracking Service (`services/foregroundTracker.ts`)

Polls every 2 seconds when the phone is on. Detects when the user opens or switches an app, or returns to the home launcher/locks the screen.

```typescript
import { AppState, AppStateStatus } from "react-native";
import { getForegroundApp, checkUsagePermission } from "./usageStatsBridge";
import { socket } from "./socket";
import { apiClient } from "./api";

let trackingInterval: NodeJS.Timeout | null = null;
let lastPackageName: string | null = null;

// Common system launcher packages (home screen)
const LAUNCHER_PACKAGES = new Set([
  "com.google.android.apps.nexuslauncher",
  "com.sec.android.app.launcher",
  "com.miui.home",
  "com.android.launcher",
  "com.android.launcher3",
  "com.oppo.launcher",
]);

export const reportForegroundApp = async (
  packageName: string | null,
  appName?: string,
  isClosed: boolean = false
) => {
  const payload = {
    packageName: isClosed ? "" : packageName || "",
    appName: isClosed ? undefined : appName,
    openedAt: new Date().toISOString(),
    isClosed,
  };

  // 1. Primary real-time channel: WebSocket
  if (socket && socket.connected) {
    socket.emit("device:app_foreground_changed", payload);
  } else {
    // 2. Fallback channel: REST
    try {
      await apiClient.post("/apps/foreground", payload);
    } catch (err) {
      console.warn("Failed to report foreground app via REST", err);
    }
  }
};

export const startForegroundTracking = async () => {
  const hasPermission = await checkUsagePermission();
  if (!hasPermission) {
    console.warn("Usage permission not granted.");
    return;
  }

  if (trackingInterval) clearInterval(trackingInterval);

  trackingInterval = setInterval(async () => {
    try {
      const active = await getForegroundApp();
      const currentPkg = active?.packageName || null;

      // If phone is on home screen, treat as closed / idle
      const isHome = currentPkg ? LAUNCHER_PACKAGES.has(currentPkg) : true;
      const effectivePkg = isHome ? null : currentPkg;

      if (effectivePkg !== lastPackageName) {
        lastPackageName = effectivePkg;
        if (effectivePkg && active) {
          reportForegroundApp(effectivePkg, active.appName, false);
        } else {
          reportForegroundApp(null, undefined, true);
        }
      }
    } catch (err) {
      console.error("Error inspecting foreground app", err);
    }
  }, 2000);
};

export const stopForegroundTracking = () => {
  if (trackingInterval) {
    clearInterval(trackingInterval);
    trackingInterval = null;
  }
  if (lastPackageName) {
    reportForegroundApp(null, undefined, true);
    lastPackageName = null;
  }
};
```

---

### 5.3 Daily App Usage Telemetry Sync (`services/appUsageSync.ts`)

Uploads cumulative daily screen time for all applications every 10–15 minutes or when the screen turns off.

```typescript
import { getDailyUsageStats, checkUsagePermission } from "./usageStatsBridge";
import { socket } from "./socket";
import { apiClient } from "./api";

export const syncDailyAppUsage = async () => {
  const hasPermission = await checkUsagePermission();
  if (!hasPermission) return;

  try {
    const rawApps = await getDailyUsageStats();
    if (!rawApps || rawApps.length === 0) return;

    const payload = {
      date: new Date().toISOString().slice(0, 10),
      apps: rawApps.map((a) => ({
        packageName: a.packageName,
        appName: a.appName,
        usageSeconds: a.usageSeconds,
        launchCount: a.launchCount ?? 1,
      })),
    };

    // 1. Emit via WebSocket
    if (socket && socket.connected) {
      socket.emit("device:app_usage_synced", payload);
    } else {
      // 2. Fallback REST
      await apiClient.post("/apps/usage", payload);
    }

    console.log(`Synced usage stats for ${rawApps.length} apps.`);
  } catch (err) {
    console.error("Failed to sync daily app usage telemetry", err);
  }
};

// Start periodic 10-minute sync loop
let syncInterval: NodeJS.Timeout | null = null;

export const startPeriodicUsageSync = () => {
  if (syncInterval) clearInterval(syncInterval);
  // Initial sync on start
  syncDailyAppUsage();
  // Repeat every 10 minutes (600,000 ms)
  syncInterval = setInterval(syncDailyAppUsage, 10 * 60 * 1000);
};

export const stopPeriodicUsageSync = () => {
  if (syncInterval) {
    clearInterval(syncInterval);
    syncInterval = null;
  }
};
```

---

### 5.4 Handling Remote App Blocking (Socket & FCM Silent Push)

When the parent clicks "Block" in the web portal, the server dispatches `device:app_blocked` over Socket.IO and sends a high-priority FCM silent data push (`pushType: "BLOCK_APP"`).

```typescript
import { socket } from "./socket";
import { Alert } from "react-native";

export const registerAppBlockListeners = (
  onAppBlocked?: (packageName: string, appName: string) => void
) => {
  if (!socket) return;

  socket.on(
    "device:app_blocked",
    (payload: { packageName: string; appName: string }) => {
      console.log(`App blocked by parent: ${payload.appName}`);

      // Call callback to show blocking overlay or return to home
      onAppBlocked?.(payload.packageName, payload.appName);

      // Acknowledge receipt back to server
      socket.emit("app:block_synced", {
        packageName: payload.packageName,
        isBlocked: true,
      });
    }
  );

  socket.on(
    "device:app_unblocked",
    (payload: { packageName: string; appName: string }) => {
      console.log(`App unblocked: ${payload.appName}`);
      socket.emit("app:block_synced", {
        packageName: payload.packageName,
        isBlocked: false,
      });
    }
  );
};
```

---

### 5.5 App Initialization (`App.tsx` or Root Component)

```tsx
import React, { useEffect, useState } from "react";
import { View, Text, Button, Modal, StyleSheet } from "react-native";
import { checkUsagePermission, openUsageSettings } from "./services/usageStatsBridge";
import { startForegroundTracking, stopForegroundTracking } from "./services/foregroundTracker";
import { startPeriodicUsageSync, stopPeriodicUsageSync } from "./services/appUsageSync";
import { registerAppBlockListeners } from "./services/appBlockListener";

export default function App() {
  const [hasPermission, setHasPermission] = useState<boolean>(true);

  useEffect(() => {
    const initTelemetry = async () => {
      const permitted = await checkUsagePermission();
      setHasPermission(permitted);

      if (permitted) {
        startForegroundTracking();
        startPeriodicUsageSync();
        registerAppBlockListeners((pkg, name) => {
          // Trigger full-screen blocking overlay if this app is currently open
        });
      }
    };

    initTelemetry();

    return () => {
      stopForegroundTracking();
      stopPeriodicUsageSync();
    };
  }, []);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>ScudoKid Child Shield</Text>

      {/* Permission Modal */}
      {!hasPermission && (
        <Modal visible={!hasPermission} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <Text style={styles.modalTitle}>Permission Required</Text>
              <Text style={styles.modalDesc}>
                To enable screen time safety and app monitoring, ScudoKid requires Usage Access.
              </Text>
              <Button
                title="Enable in Settings"
                onPress={() => {
                  openUsageSettings();
                  // Re-check after returning from settings
                }}
              />
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", alignItems: "center" },
  title: { fontSize: 20, fontWeight: "bold" },
  modalBackdrop: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "center", padding: 20 },
  modalCard: { backgroundColor: "white", padding: 24, borderRadius: 16 },
  modalTitle: { fontSize: 18, fontWeight: "bold", marginBottom: 8 },
  modalDesc: { fontSize: 14, color: "#666", marginBottom: 16 },
});
```

