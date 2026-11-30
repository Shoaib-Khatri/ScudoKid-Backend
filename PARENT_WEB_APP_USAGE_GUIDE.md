# ScudoKid - Parent Next.js Web Integration Guide
## App Usage Tracking & Currently Active (Foreground) App Monitoring

This guide provides instructions and production-grade code for implementing **Currently Active (Foreground) App Monitoring** and **Daily App Usage Breakdown** in the **ScudoKid Parent Next.js Web Application**.

---

## 1. Architectural Overview

```
┌─────────────────────────────────┐                 ┌─────────────────────────────────┐
│     Child React Native App      │                 │     Parent Next.js Web App      │
│  (Detects Foreground & Usage)   │                 │  (Live Monitoring & Analytics)  │
└────────────────┬────────────────┘                 └────────────────▲────────────────┘
                 │                                                   │
                 │ WebSocket / REST                                  │ WebSocket (Real-Time)
                 │ - "device:app_foreground_changed"                 │ - "parent:child_current_app_changed"
                 │ - "device:app_usage_synced"                       │ - "parent:child_app_usage_updated"
                 │                                                   │
                 ▼                                                   │
┌────────────────────────────────────────────────────────────────────┴────────────────┐
│                              ScudoKid Backend Server                                │
│  - Authenticated Parent Room: `user:<parentId>`                                     │
│  - Tracks active foreground package & persists in `Child.deviceInfo.currentApp`     │
│  - Records daily screen time per app in `app_daily_usages` table                    │
│  - Computes percentages, minutes, and rank breakdowns                               │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. API Endpoints Reference

All parent endpoints require an `Authorization: Bearer <parent_jwt>` header.

### Endpoints Summary

| Method | Endpoint | Query / Param | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/v1/apps/:childId/current` | `childId` (Path) | Retrieves the app currently running in the foreground on the child's device right now |
| `GET` | `/api/v1/apps/:childId/usage` | `childId` (Path), `date` (Query: `YYYY-MM-DD`, optional) | Retrieves total daily app usage and ranked breakdown per app |
| `GET` | `/api/v1/apps/:childId/usage/history` | `childId` (Path), `packageName` (Query, required), `days` (Query, optional, default `7`, max `90`) | Retrieves day-by-day usage history for one specific app over the last N days |
| `PATCH` | `/api/v1/apps/:childId/block` | `childId` (Path), Body: `{ packageName, isBlocked }` | Remotely blocks or unblocks an app on the child's phone |

---

### Sample Responses

#### 1. `GET /api/v1/apps/:childId/current`
```json
{
  "meta": { "status": 200, "message": "Currently open app retrieved successfully." },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "currentlyOpenApp": {
      "packageName": "com.google.android.youtube",
      "appName": "YouTube",
      "icon": "https://api.scudokid.com/uploads/icons/com.google.android.youtube.png",
      "category": "Entertainment",
      "isBlocked": false,
      "usageSeconds": 3600,
      "usageMinutes": 60,
      "launchCount": 5,
      "isCurrentlyOpen": true,
      "lastOpenedAt": "2026-11-04T16:00:00.000Z",
      "percentage": 50.0
    },
    "message": "YouTube is currently active."
  }
}
```
*(When no app is in the foreground, e.g. on home launcher or phone is locked, `currentlyOpenApp` is `null`)*.

#### 2. `GET /api/v1/apps/:childId/usage?date=2026-11-04`
```json
{
  "meta": { "status": 200, "message": "App usage retrieved successfully." },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "date": "2026-11-04",
    "totalUsageSeconds": 7200,
    "totalUsageMinutes": 120,
    "currentlyOpenApp": {
      "packageName": "com.google.android.youtube",
      "appName": "YouTube",
      "icon": "https://api.scudokid.com/uploads/icons/com.google.android.youtube.png",
      "category": "Entertainment",
      "isBlocked": false,
      "usageSeconds": 3600,
      "usageMinutes": 60,
      "launchCount": 5,
      "isCurrentlyOpen": true,
      "lastOpenedAt": "2026-11-04T16:00:00.000Z",
      "percentage": 50.0
    },
    "apps": [
      {
        "packageName": "com.google.android.youtube",
        "appName": "YouTube",
        "icon": "https://api.scudokid.com/uploads/icons/com.google.android.youtube.png",
        "category": "Entertainment",
        "isBlocked": false,
        "usageSeconds": 3600,
        "usageMinutes": 60,
        "launchCount": 5,
        "isCurrentlyOpen": true,
        "lastOpenedAt": "2026-11-04T16:00:00.000Z",
        "percentage": 50.0
      },
      {
        "packageName": "com.zhiliaoapp.musically",
        "appName": "TikTok",
        "icon": "https://api.scudokid.com/uploads/icons/com.zhiliaoapp.musically.png",
        "category": "Social",
        "isBlocked": false,
        "usageSeconds": 2400,
        "usageMinutes": 40,
        "launchCount": 8,
        "isCurrentlyOpen": false,
        "lastOpenedAt": "2026-11-04T14:15:00.000Z",
        "percentage": 33.3
      },
      {
        "packageName": "com.duolingo",
        "appName": "Duolingo",
        "icon": "https://api.scudokid.com/uploads/icons/com.duolingo.png",
        "category": "Education",
        "isBlocked": false,
        "usageSeconds": 1200,
        "usageMinutes": 20,
        "launchCount": 2,
        "isCurrentlyOpen": false,
        "lastOpenedAt": "2026-11-04T10:00:00.000Z",
        "percentage": 16.7
      }
    ],
    "message": "App usage retrieved successfully."
  }
}
```

#### 3. `GET /api/v1/apps/:childId/usage/history?packageName=com.zhiliaoapp.musically&days=7`
```json
{
  "meta": { "status": 200, "message": "App usage history retrieved successfully." },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "packageName": "com.zhiliaoapp.musically",
    "appName": "TikTok",
    "days": 7,
    "startDate": "2026-10-29",
    "endDate": "2026-11-04",
    "totalUsageSeconds": 16200,
    "totalUsageMinutes": 270,
    "history": [
      { "date": "2026-10-29", "usageSeconds": 1800, "usageMinutes": 30, "launchCount": 4 },
      { "date": "2026-10-30", "usageSeconds": 3600, "usageMinutes": 60, "launchCount": 9 },
      { "date": "2026-10-31", "usageSeconds": 0,    "usageMinutes": 0,  "launchCount": 0 },
      { "date": "2026-11-01", "usageSeconds": 2700, "usageMinutes": 45, "launchCount": 6 },
      { "date": "2026-11-02", "usageSeconds": 1200, "usageMinutes": 20, "launchCount": 3 },
      { "date": "2026-11-03", "usageSeconds": 4500, "usageMinutes": 75, "launchCount": 11 },
      { "date": "2026-11-04", "usageSeconds": 2400, "usageMinutes": 40, "launchCount": 8 }
    ],
    "message": "App usage history retrieved successfully."
  }
}
```
Days with no recorded usage are zero-filled rather than omitted, so the array always has exactly `days` entries in chronological order — convenient for charting directly.

---

## 3. Real-Time Socket.IO Events

The parent portal connects using Socket.IO with the parent JWT in `auth.token`.

```typescript
// Connect socket
const socket = io(process.env.NEXT_PUBLIC_API_URL, {
  auth: { token: `Bearer ${parentToken}` },
  transports: ["websocket", "polling"],
});
```

### Events Received by Parent

| Socket Event | Trigger | Payload Structure |
| :--- | :--- | :--- |
| `parent:child_current_app_changed` | Child opens, switches, or closes foreground app | `{ childId: string, childName: string, currentApp: AppUsageItem \| null, timestamp: string }` |
| `parent:child_app_usage_updated` | Child syncs cumulative app usage records | `{ childId: string, childName: string, date: string, totalUsageSeconds: number, totalUsageMinutes: number, appsCount: number, timestamp: string }` |
| `device:app_blocked` | An app was blocked by parent | `{ childId: string, packageName: string, appName: string, isBlocked: true }` |
| `device:app_unblocked` | An app was unblocked by parent | `{ childId: string, packageName: string, appName: string, isBlocked: false }` |

---

## 4. TypeScript Type Definitions

Create `types/appUsage.ts`:

```typescript
export interface AppUsageItem {
  packageName: string;
  appName: string;
  icon?: string | null;
  category?: string | null;
  isBlocked: boolean;
  usageSeconds: number;
  usageMinutes: number;
  launchCount: number;
  isCurrentlyOpen: boolean;
  lastOpenedAt?: string | null;
  percentage: number;
}

export interface ChildAppUsageData {
  childId: string;
  date: string;
  totalUsageSeconds: number;
  totalUsageMinutes: number;
  currentlyOpenApp: AppUsageItem | null;
  apps: AppUsageItem[];
  message: string;
}

export interface CurrentAppChangedEvent {
  childId: string;
  childName: string;
  currentApp: AppUsageItem | null;
  timestamp: string;
}

export interface AppUsageUpdatedEvent {
  childId: string;
  childName: string;
  date: string;
  totalUsageSeconds: number;
  totalUsageMinutes: number;
  appsCount: number;
  timestamp: string;
}

export interface AppUsageHistoryDay {
  date: string;
  usageSeconds: number;
  usageMinutes: number;
  launchCount: number;
}

export interface AppUsageHistoryData {
  childId: string;
  packageName: string;
  appName: string;
  days: number;
  startDate: string;
  endDate: string;
  totalUsageSeconds: number;
  totalUsageMinutes: number;
  history: AppUsageHistoryDay[];
  message: string;
}
```

---

## 5. Next.js Implementation

### 5.1 Custom Hook: `useChildAppUsage` (`hooks/useChildAppUsage.ts`)

This hook fetches initial data, handles date switching, and updates state in real-time when socket events arrive.

```typescript
"use client";

import { useEffect, useState, useCallback } from "react";
import { useSocket } from "@/context/SocketContext";
import {
  AppUsageItem,
  ChildAppUsageData,
  CurrentAppChangedEvent,
  AppUsageUpdatedEvent,
} from "@/types/appUsage";

export const useChildAppUsage = (childId: string, initialDate?: string) => {
  const { socket } = useSocket();
  const [selectedDate, setSelectedDate] = useState<string>(
    initialDate || new Date().toISOString().slice(0, 10)
  );
  const [usageData, setUsageData] = useState<ChildAppUsageData | null>(null);
  const [currentlyOpenApp, setCurrentlyOpenApp] = useState<AppUsageItem | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // 1. Fetch Daily App Usage via REST
  const fetchUsage = useCallback(async (date: string) => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/v1/apps/${childId}/usage?date=${date}`, {
        headers: { "Content-Type": "application/json" },
      });
      const json = await res.json();
      if (res.ok) {
        setUsageData(json.data);
        setCurrentlyOpenApp(json.data.currentlyOpenApp);
      } else {
        setError(json.message || "Failed to load app usage data.");
      }
    } catch (err: any) {
      setError(err.message || "Network error loading app usage.");
    } finally {
      setIsLoading(false);
    }
  }, [childId]);

  useEffect(() => {
    fetchUsage(selectedDate);
  }, [fetchUsage, selectedDate]);

  // 2. Real-Time Socket Listeners
  useEffect(() => {
    if (!socket) return;

    // A. Real-time foreground app switch
    const handleForegroundChanged = (payload: CurrentAppChangedEvent) => {
      if (payload.childId !== childId) return;

      setCurrentlyOpenApp(payload.currentApp);

      // Also update currentlyOpen flag in existing apps list
      setUsageData((prev) => {
        if (!prev) return prev;
        const updatedApps = prev.apps.map((app) => ({
          ...app,
          isCurrentlyOpen: payload.currentApp
            ? app.packageName === payload.currentApp.packageName
            : false,
        }));
        return {
          ...prev,
          currentlyOpenApp: payload.currentApp,
          apps: updatedApps,
        };
      });
    };

    // B. Real-time usage sync
    const handleUsageUpdated = (payload: AppUsageUpdatedEvent) => {
      if (payload.childId !== childId) return;
      // Refresh current date view if matching
      if (payload.date === selectedDate) {
        fetchUsage(selectedDate);
      }
    };

    // C. Remote app block toggle listener
    const handleAppBlocked = (payload: { childId: string; packageName: string; isBlocked: boolean }) => {
      if (payload.childId !== childId) return;
      setUsageData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          apps: prev.apps.map((app) =>
            app.packageName === payload.packageName
              ? { ...app, isBlocked: payload.isBlocked }
              : app
          ),
        };
      });
    };

    socket.on("parent:child_current_app_changed", handleForegroundChanged);
    socket.on("parent:child_app_usage_updated", handleUsageUpdated);
    socket.on("device:app_blocked", handleAppBlocked);
    socket.on("device:app_unblocked", handleAppBlocked);

    return () => {
      socket.off("parent:child_current_app_changed", handleForegroundChanged);
      socket.off("parent:child_app_usage_updated", handleUsageUpdated);
      socket.off("device:app_blocked", handleAppBlocked);
      socket.off("device:app_unblocked", handleAppBlocked);
    };
  }, [socket, childId, selectedDate, fetchUsage]);

  // 3. Toggle App Block Action
  const toggleBlockApp = async (packageName: string, isBlocked: boolean) => {
    try {
      const res = await fetch(`/api/v1/apps/${childId}/block`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ packageName, isBlocked }),
      });
      if (res.ok) {
        // Optimistic UI update
        setUsageData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            apps: prev.apps.map((app) =>
              app.packageName === packageName ? { ...app, isBlocked } : app
            ),
          };
        });
      }
    } catch (err) {
      console.error("Failed to toggle block status", err);
    }
  };

  return {
    usageData,
    currentlyOpenApp,
    selectedDate,
    setSelectedDate,
    isLoading,
    error,
    refetch: () => fetchUsage(selectedDate),
    toggleBlockApp,
  };
};
```

---

### 5.2 Custom Hook: `useAppUsageHistory` (`hooks/useAppUsageHistory.ts`)

Fetches the last N days (default 7) of usage history for one specific app — e.g. for a per-app trend chart on an app's detail screen.

```typescript
"use client";

import { useEffect, useState, useCallback } from "react";
import { AppUsageHistoryData } from "@/types/appUsage";

export const useAppUsageHistory = (
  childId: string,
  packageName: string | null,
  days: number = 7
) => {
  const [data, setData] = useState<AppUsageHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHistory = useCallback(async () => {
    if (!packageName) return;
    setIsLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/v1/apps/${childId}/usage/history?packageName=${encodeURIComponent(
          packageName
        )}&days=${days}`,
        { headers: { "Content-Type": "application/json" } }
      );
      const json = await res.json();
      if (res.ok) {
        setData(json.data);
      } else {
        setError(json.message || "Failed to load app usage history.");
      }
    } catch (err: any) {
      setError(err.message || "Network error loading app usage history.");
    } finally {
      setIsLoading(false);
    }
  }, [childId, packageName, days]);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory]);

  return { data, isLoading, error, refetch: fetchHistory };
};
```

Usage: tapping an app row in `AppUsageList` (§5.3) can open a detail panel calling `useAppUsageHistory(childId, selectedApp.packageName, 7)` and plotting `data.history` (one zero-filled entry per day, chronological) as a 7-day bar/line chart.

---

### 5.3 Component: Currently Active App Card (`components/apps/CurrentlyOpenAppCard.tsx`)

Displays an animated live radar card indicating which app is running right now.

```tsx
"use client";

import React from "react";
import Image from "next/image";
import { AppUsageItem } from "@/types/appUsage";

interface Props {
  app: AppUsageItem | null;
  childName: string;
}

export const CurrentlyOpenAppCard: React.FC<Props> = ({ app, childName }) => {
  if (!app) {
    return (
      <div className="rounded-2xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="relative flex h-3 w-3">
            <span className="relative inline-flex rounded-full h-3 w-3 bg-gray-400"></span>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">
              Currently Active App
            </h3>
            <p className="text-base text-gray-700 dark:text-gray-300 mt-1">
              {childName} is currently on the home screen or the device is idle/locked.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider">
            Active Right Now
          </span>
        </div>
        {app.category && (
          <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300">
            {app.category}
          </span>
        )}
      </div>

      <div className="mt-4 flex items-center gap-4">
        <div className="h-14 w-14 rounded-2xl bg-white dark:bg-zinc-800 border border-emerald-100 dark:border-zinc-700 shadow-sm flex items-center justify-center overflow-hidden flex-shrink-0">
          {app.icon ? (
            <Image
              src={app.icon}
              alt={app.appName}
              width={48}
              height={48}
              className="object-contain"
            />
          ) : (
            <div className="text-xl font-bold text-emerald-600">
              {app.appName.charAt(0)}
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0">
          <h4 className="text-lg font-bold text-gray-900 dark:text-white truncate">
            {app.appName}
          </h4>
          <p className="text-xs text-gray-500 truncate font-mono">
            {app.packageName}
          </p>
          <div className="mt-1 flex items-center gap-3 text-xs text-gray-600 dark:text-gray-400">
            <span>Used today: <strong>{app.usageMinutes}m</strong></span>
            <span>•</span>
            <span>Opened: <strong>{app.launchCount} times</strong></span>
          </div>
        </div>
      </div>
    </div>
  );
};
```

---

### 5.4 Component: App Usage List & Analytics (`components/apps/AppUsageList.tsx`)

Displays the full ranking of apps used, cumulative screen time, and block action toggles.

```tsx
"use client";

import React from "react";
import Image from "next/image";
import { AppUsageItem } from "@/types/appUsage";

interface Props {
  apps: AppUsageItem[];
  totalMinutes: number;
  onToggleBlock: (packageName: string, isBlocked: boolean) => void;
}

export const AppUsageList: React.FC<Props> = ({ apps, totalMinutes, onToggleBlock }) => {
  if (apps.length === 0) {
    return (
      <div className="text-center py-12 bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800">
        <p className="text-gray-500 text-sm">No app usage reported for this day.</p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-gray-200 dark:border-zinc-800 shadow-sm overflow-hidden">
      <div className="p-5 border-b border-gray-100 dark:border-zinc-800 flex items-center justify-between">
        <div>
          <h3 className="font-semibold text-gray-900 dark:text-white text-base">
            Applications Used
          </h3>
          <p className="text-xs text-gray-500">
            Total active screen time: {Math.floor(totalMinutes / 60)}h {totalMinutes % 60}m
          </p>
        </div>
        <span className="text-xs font-medium text-gray-500 bg-gray-100 dark:bg-zinc-800 px-3 py-1 rounded-full">
          {apps.length} {apps.length === 1 ? "App" : "Apps"}
        </span>
      </div>

      <div className="divide-y divide-gray-100 dark:divide-zinc-800">
        {apps.map((app) => (
          <div
            key={app.packageName}
            className={`p-4 flex items-center gap-4 transition hover:bg-gray-50 dark:hover:bg-zinc-800/50 ${
              app.isCurrentlyOpen ? "bg-emerald-50/30 dark:bg-emerald-950/10" : ""
            }`}
          >
            {/* App Icon */}
            <div className="h-11 w-11 rounded-xl bg-gray-100 dark:bg-zinc-800 flex items-center justify-center overflow-hidden flex-shrink-0">
              {app.icon ? (
                <Image
                  src={app.icon}
                  alt={app.appName}
                  width={36}
                  height={36}
                  className="object-contain"
                />
              ) : (
                <span className="text-sm font-bold text-gray-500">
                  {app.appName.charAt(0)}
                </span>
              )}
            </div>

            {/* App Details & Progress Bar */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-1">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-sm text-gray-900 dark:text-white truncate">
                    {app.appName}
                  </span>
                  {app.isCurrentlyOpen && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300">
                      LIVE
                    </span>
                  )}
                  {app.isBlocked && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300">
                      BLOCKED
                    </span>
                  )}
                </div>
                <div className="text-right">
                  <span className="text-sm font-bold text-gray-900 dark:text-white">
                    {app.usageMinutes}m
                  </span>
                  <span className="text-xs text-gray-400 ml-1.5 font-medium">
                    ({app.percentage}%)
                  </span>
                </div>
              </div>

              {/* Visual Usage Percentage Bar */}
              <div className="w-full bg-gray-100 dark:bg-zinc-800 rounded-full h-1.5 overflow-hidden">
                <div
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    app.isBlocked
                      ? "bg-rose-500"
                      : app.isCurrentlyOpen
                      ? "bg-emerald-500"
                      : "bg-indigo-600"
                  }`}
                  style={{ width: `${Math.min(100, Math.max(2, app.percentage))}%` }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between text-[11px] text-gray-400">
                <span>{app.category || "General"}</span>
                <span>Opened {app.launchCount} times</span>
              </div>
            </div>

            {/* Quick Block Toggle Button */}
            <button
              onClick={() => onToggleBlock(app.packageName, !app.isBlocked)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition ${
                app.isBlocked
                  ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                  : "bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 text-rose-600 dark:text-rose-400"
              }`}
            >
              {app.isBlocked ? "Unblock" : "Block"}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
```

---

### 5.5 Full Page Implementation (`app/(dashboard)/children/[childId]/apps/page.tsx`)

```tsx
"use client";

import React from "react";
import { useParams } from "next/navigation";
import { useChildAppUsage } from "@/hooks/useChildAppUsage";
import { CurrentlyOpenAppCard } from "@/components/apps/CurrentlyOpenAppCard";
import { AppUsageList } from "@/components/apps/AppUsageList";

export default function ChildAppsPage() {
  const { childId } = useParams() as { childId: string };
  const {
    usageData,
    currentlyOpenApp,
    selectedDate,
    setSelectedDate,
    isLoading,
    error,
    toggleBlockApp,
  } = useChildAppUsage(childId);

  const todayStr = new Date().toISOString().slice(0, 10);

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      {/* Header and Date Selector */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            App Usage & Activity
          </h1>
          <p className="text-sm text-gray-500">
            Monitor real-time active apps and cumulative daily screen time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <input
            type="date"
            max={todayStr}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="px-3 py-2 text-sm rounded-xl border border-gray-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-gray-900 dark:text-white shadow-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          {selectedDate !== todayStr && (
            <button
              onClick={() => setSelectedDate(todayStr)}
              className="text-xs text-indigo-600 font-semibold hover:underline"
            >
              Back to Today
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-4 bg-rose-50 text-rose-700 rounded-xl text-sm border border-rose-200">
          {error}
        </div>
      )}

      {/* Currently Active App Live Banner */}
      <CurrentlyOpenAppCard
        app={currentlyOpenApp}
        childName={usageData?.childId ? "Child" : "Your child"}
      />

      {/* Applications List & Breakdown */}
      {isLoading ? (
        <div className="h-64 flex items-center justify-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600" />
        </div>
      ) : (
        <AppUsageList
          apps={usageData?.apps || []}
          totalMinutes={usageData?.totalUsageMinutes || 0}
          onToggleBlock={toggleBlockApp}
        />
      )}
    </div>
  );
}
```

