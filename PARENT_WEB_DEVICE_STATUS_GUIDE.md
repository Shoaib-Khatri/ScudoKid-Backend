# ScudoKid - Parent Next.js Web Integration Guide
## Real-Time Online Status, Battery Monitoring & Low Battery Alerts

This guide documents how to implement real-time child device telemetry in the **ScudoKid Parent Next.js Web Application**. It covers live online/offline status, battery level percentage, charging indicators, and critical low battery alerts.

---

## 1. Architectural Overview

```
┌─────────────────────────────────┐                 ┌─────────────────────────────────┐
│     Child React Native App      │                 │     Parent Next.js Web App      │
│  (Emits Battery / Connectivity) │                 │  (Listens to Live Socket Events)│
└────────────────┬────────────────┘                 └────────────────▲────────────────┘
                 │                                                   │
                 │ WebSocket                                         │ WebSocket
                 │ ("device:battery", "device:connectivity")         │ ("parent:child_battery_updated",
                 ▼                                                   │  "parent:child_online_status_changed",
┌────────────────────────────────────────────────────────────────────┴────────────────┐
│                              ScudoKid Backend Server                                │
│  - Authenticated Parent Room: `user:<parentId>`                                     │
│  - Automatically detects socket connect/disconnect & broadcasts online state        │
│  - Evaluates low battery (<= 15% & not charging) & emits critical safety alerts     │
└─────────────────────────────────────────────────────────────────────────────────────┘
```

---

## 2. API Endpoints & Initial State Loading

When the parent loads the dashboard or child detail page, fetch initial telemetry data via REST before establishing socket listeners:

### Endpoints

| Endpoint | Method | Role | Description |
| :--- | :--- | :--- | :--- |
| `/api/v1/child/all` | `GET` | Parent | Returns all children with `isOnline`, `lastSeenAt`, and `battery: { level, isCharging }` |
| `/api/v1/child/:childId` | `GET` | Parent | Returns child profile with live device status |
| `/api/v1/device/:childId/profile` | `GET` | Parent | Returns comprehensive device specs (RAM, storage, battery, Wi-Fi SSID, network type) |

### Sample Response (`GET /api/v1/child/:childId`)

```json
{
  "meta": { "status": 200, "message": "Child retrieved successfully." },
  "data": {
    "id": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "name": "Alex",
    "isOnline": true,
    "lastSeenAt": "2026-11-04T16:03:00.000Z",
    "battery": {
      "level": 42,
      "isCharging": false
    },
    "deviceProfile": {
      "networkType": "WIFI",
      "wifiSsid": "Home_5G",
      "model": "Pixel 7 Pro",
      "batteryLevel": 42,
      "isCharging": false,
      "isOnline": true,
      "lastSeenAt": "2026-11-04T16:03:00.000Z"
    }
  }
}
```

---

## 3. Real-Time Socket Events Reference

The parent client connects with a Bearer JWT. The backend automatically joins the socket to room `user:<parentId>`.

### Socket Events Received by Parent

| Event Name | Trigger | Payload |
| :--- | :--- | :--- |
| `parent:child_online_status_changed` | Child connects, disconnects, or reports network state | `{ childId, childName, isOnline, lastSeenAt, networkType, wifiSsid }` |
| `parent:child_battery_updated` | Child battery % changes or charger plugged/unplugged | `{ childId, batteryLevel, isCharging, powerSource, isLowBattery, timestamp }` |
| `parent:child_low_battery_alert` | Child battery drops to &le; 15% and is not charging | `{ childId, batteryLevel, isCharging, message, timestamp }` |

---

## 4. Next.js Implementation

### 4.1 Socket Client Singleton (`lib/socket.ts`)

```typescript
import { io, Socket } from "socket.io-client";

let socket: Socket | null = null;

export const getSocket = (token?: string): Socket => {
  if (!socket && token) {
    socket = io(process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000", {
      auth: { token: `Bearer ${token}` },
      transports: ["websocket", "polling"],
      autoConnect: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
    });

    socket.on("connect", () => {
      console.log("[Socket] Connected to ScudoKid server:", socket?.id);
    });

    socket.on("disconnect", (reason) => {
      console.log("[Socket] Disconnected:", reason);
    });
  }
  return socket!;
};

export const disconnectSocket = () => {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
};
```

---

### 4.2 Custom React Hook (`hooks/useChildDeviceStatus.ts`)

```typescript
"use client";

import { useEffect, useState, useCallback } from "react";
import { getSocket } from "@/lib/socket";

export interface ChildDeviceStatus {
  isOnline: boolean;
  lastSeenAt: string | null;
  batteryLevel: number | null;
  isCharging: boolean;
  powerSource: string | null;
  networkType: string | null;
  wifiSsid: string | null;
  isLowBattery: boolean;
}

interface UseChildDeviceStatusOptions {
  childId: string;
  initialStatus?: Partial<ChildDeviceStatus>;
  token: string;
  onLowBatteryAlert?: (alert: { childId: string; batteryLevel: number; message: string }) => void;
}

export const useChildDeviceStatus = ({
  childId,
  initialStatus,
  token,
  onLowBatteryAlert,
}: UseChildDeviceStatusOptions) => {
  const [status, setStatus] = useState<ChildDeviceStatus>({
    isOnline: initialStatus?.isOnline ?? false,
    lastSeenAt: initialStatus?.lastSeenAt ?? null,
    batteryLevel: initialStatus?.batteryLevel ?? null,
    isCharging: initialStatus?.isCharging ?? false,
    powerSource: initialStatus?.powerSource ?? null,
    networkType: initialStatus?.networkType ?? null,
    wifiSsid: initialStatus?.wifiSsid ?? null,
    isLowBattery: (initialStatus?.batteryLevel ?? 100) <= 15 && !initialStatus?.isCharging,
  });

  useEffect(() => {
    if (!token || !childId) return;

    const socket = getSocket(token);

    // 1. Online / Offline status listener
    const handleOnlineStatus = (data: {
      childId: string;
      isOnline: boolean;
      lastSeenAt: string;
      networkType?: string;
      wifiSsid?: string;
    }) => {
      if (data.childId !== childId) return;

      setStatus((prev) => ({
        ...prev,
        isOnline: data.isOnline,
        lastSeenAt: data.lastSeenAt,
        networkType: data.networkType ?? prev.networkType,
        wifiSsid: data.wifiSsid ?? prev.wifiSsid,
      }));
    };

    // 2. Battery telemetry listener
    const handleBatteryUpdated = (data: {
      childId: string;
      batteryLevel: number;
      isCharging: boolean;
      powerSource?: string | null;
      isLowBattery: boolean;
      timestamp: string;
    }) => {
      if (data.childId !== childId) return;

      setStatus((prev) => ({
        ...prev,
        batteryLevel: data.batteryLevel,
        isCharging: data.isCharging,
        powerSource: data.powerSource ?? prev.powerSource,
        isLowBattery: data.isLowBattery,
        lastSeenAt: data.timestamp,
      }));
    };

    // 3. Low Battery Safety Alert listener
    const handleLowBatteryAlert = (data: {
      childId: string;
      batteryLevel: number;
      isCharging: boolean;
      message: string;
      timestamp: string;
    }) => {
      if (data.childId !== childId) return;

      setStatus((prev) => ({
        ...prev,
        batteryLevel: data.batteryLevel,
        isCharging: data.isCharging,
        isLowBattery: true,
      }));

      onLowBatteryAlert?.({
        childId: data.childId,
        batteryLevel: data.batteryLevel,
        message: data.message,
      });
    };

    socket.on("parent:child_online_status_changed", handleOnlineStatus);
    socket.on("parent:child_battery_updated", handleBatteryUpdated);
    socket.on("parent:child_low_battery_alert", handleLowBatteryAlert);

    return () => {
      socket.off("parent:child_online_status_changed", handleOnlineStatus);
      socket.off("parent:child_battery_updated", handleBatteryUpdated);
      socket.off("parent:child_low_battery_alert", handleLowBatteryAlert);
    };
  }, [childId, token, onLowBatteryAlert]);

  return status;
};
```

---

### 4.3 UI Components

#### A. Battery Indicator Component (`components/device/BatteryIndicator.tsx`)

```tsx
"use client";

import React from "react";
import { Battery, BatteryCharging, BatteryWarning } from "lucide-react";

interface BatteryIndicatorProps {
  level: number | null;
  isCharging?: boolean;
}

export const BatteryIndicator: React.FC<BatteryIndicatorProps> = ({
  level,
  isCharging = false,
}) => {
  if (level === null || level === undefined) {
    return <span className="text-gray-400 text-xs font-mono">--%</span>;
  }

  const isLow = level <= 15;
  const isMedium = level > 15 && level <= 40;

  const colorClass = isCharging
    ? "text-green-500"
    : isLow
    ? "text-red-500 font-bold"
    : isMedium
    ? "text-amber-500"
    : "text-emerald-600";

  return (
    <div className={`flex items-center gap-1.5 text-sm ${colorClass}`}>
      {isCharging ? (
        <BatteryCharging className="w-5 h-5 animate-pulse text-green-500" />
      ) : isLow ? (
        <BatteryWarning className="w-5 h-5 text-red-500 animate-bounce" />
      ) : (
        <Battery className="w-5 h-5" />
      )}
      <span className="font-semibold">{level}%</span>
      {isCharging && <span className="text-xs text-gray-500">(Charging)</span>}
    </div>
  );
};
```

---

#### B. Online Status Badge Component (`components/device/OnlineStatusBadge.tsx`)

```tsx
"use client";

import React from "react";

interface OnlineStatusBadgeProps {
  isOnline: boolean;
  lastSeenAt?: string | null;
}

export const OnlineStatusBadge: React.FC<OnlineStatusBadgeProps> = ({
  isOnline,
  lastSeenAt,
}) => {
  return (
    <div className="flex items-center gap-2">
      <span className="relative flex h-2.5 w-2.5">
        {isOnline && (
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
        )}
        <span
          className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
            isOnline ? "bg-green-500" : "bg-gray-400"
          }`}
        ></span>
      </span>
      <span
        className={`text-xs font-medium uppercase tracking-wider ${
          isOnline ? "text-green-700" : "text-gray-500"
        }`}
      >
        {isOnline ? "Online" : "Offline"}
      </span>
      {!isOnline && lastSeenAt && (
        <span className="text-[11px] text-gray-400">
          (Last seen: {new Date(lastSeenAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})
        </span>
      )}
    </div>
  );
};
```

---

#### C. Full Child Card with Live Telemetry (`components/device/ChildDeviceCard.tsx`)

```tsx
"use client";

import React from "react";
import { useChildDeviceStatus } from "@/hooks/useChildDeviceStatus";
import { BatteryIndicator } from "./BatteryIndicator";
import { OnlineStatusBadge } from "./OnlineStatusBadge";
import { Wifi, AlertTriangle } from "lucide-react";

interface ChildDeviceCardProps {
  child: {
    id: string;
    name: string;
    image?: string | null;
    isOnline: boolean;
    lastSeenAt?: string | null;
    battery?: { level: number; isCharging: boolean };
    deviceProfile?: { networkType?: string; wifiSsid?: string };
  };
  token: string;
}

export const ChildDeviceCard: React.FC<ChildDeviceCardProps> = ({ child, token }) => {
  const status = useChildDeviceStatus({
    childId: child.id,
    token,
    initialStatus: {
      isOnline: child.isOnline,
      lastSeenAt: child.lastSeenAt,
      batteryLevel: child.battery?.level ?? null,
      isCharging: child.battery?.isCharging ?? false,
      networkType: child.deviceProfile?.networkType,
      wifiSsid: child.deviceProfile?.wifiSsid,
    },
    onLowBatteryAlert: (alert) => {
      // Trigger toast notification (e.g. using react-hot-toast / Sonner)
      console.warn(`[SAFETY ALERT] ${child.name}'s battery is low: ${alert.batteryLevel}%`);
    },
  });

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-5 flex flex-col gap-4">
      {/* Critical Banner */}
      {status.isLowBattery && (
        <div className="bg-red-50 border border-red-200 text-red-700 px-3 py-2 rounded-lg flex items-center gap-2 text-xs font-semibold">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>Battery is critically low ({status.batteryLevel}%). Remind {child.name} to charge phone!</span>
        </div>
      )}

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <img
            src={child.image || "/avatar-default.png"}
            alt={child.name}
            className="w-10 h-10 rounded-full object-cover border border-gray-200"
          />
          <div>
            <h3 className="font-semibold text-gray-900">{child.name}</h3>
            <OnlineStatusBadge isOnline={status.isOnline} lastSeenAt={status.lastSeenAt} />
          </div>
        </div>

        {/* Battery */}
        <BatteryIndicator level={status.batteryLevel} isCharging={status.isCharging} />
      </div>

      {/* Network Info */}
      <div className="pt-3 border-t border-gray-50 flex items-center justify-between text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <Wifi className="w-3.5 h-3.5 text-gray-400" />
          {status.wifiSsid ? status.wifiSsid : status.networkType || "Mobile Data"}
        </span>
        <span>
          Status:{" "}
          <strong className={status.isOnline ? "text-green-600" : "text-gray-400"}>
            {status.isOnline ? "Connected" : "Disconnected"}
          </strong>
        </span>
      </div>
    </div>
  );
};
```

