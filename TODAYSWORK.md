# ScudoKid Backend — Summary of Today's Work
**Date:** November 4, 2026  
**API Specification Version:** OpenAPI 3.1.0 (v1.2.0)  
**Backend Stack:** Node.js, Express, TypeScript, Sequelize (PostgreSQL), Socket.IO, Firebase Admin (FCM), Joi, Multer

---

## Table of Contents
1. [Overview of Completed Features](#1-overview-of-completed-features)
2. [Feature 1: Web Filtering, Category Blocking & Web Insights](#2-feature-1-web-filtering-category-blocking--web-insights)
3. [Feature 2: Screen Time Management & Routines](#3-feature-2-screen-time-management--routines)
4. [Feature 3: Child Device Connectivity (isOnline), Battery & Low Battery Alert](#4-feature-3-child-device-connectivity-isonline-battery--low-battery-alert)
5. [Feature 4: Currently Active App (Foreground) & Daily App Screen Time Tracking](#5-feature-4-currently-active-app-foreground--daily-app-screen-time-tracking)
6. [Feature 5: Centralized Parent Alerts & Notifications System](#6-feature-5-centralized-parent-alerts--notifications-system)
7. [Feature 6: Emergency Voice Note (Auto-Play at Full Volume Over Lock Screen)](#7-feature-6-emergency-voice-note-auto-play-at-full-volume-over-lock-screen)
8. [Real-Time Socket.IO Events Matrix](#8-real-time-socketio-events-matrix)
9. [Integration Documentation Guides Created](#9-integration-documentation-guides-created)

---

## 1. Overview of Completed Features

Today's development delivered six major enterprise parental-control modules with complete end-to-end integration: database models, migrations, repositories, controllers, routes, schemas, real-time Socket.IO broadcasts, FCM high-priority background data pushes, and OpenAPI documentation:

| Module | Core Purpose | Key Actors |
| :--- | :--- | :--- |
| **Web Filtering** | Block custom domains and 14 preset categories, log violations, provide weekly digests & browsing analytics | Parent & Child |
| **Screen Time** | Set daily limits, bedtime/school routines, grant bonus time, child extension requests, unlock telemetry | Parent & Child |
| **Device Status** | Real-time Wi-Fi/cellular connection (`isOnline`), battery % tracking, charging state, critical low battery alerts | Child & Parent |
| **App Monitoring** | Real-time foreground app tracking (detects active package right now), daily screen time per app, remote app blocking | Child & Parent |
| **Notifications** | Persistent alerts inbox, badge counts, mark read/all-read, auto-generation from critical safety events | Parent |
| **Emergency VN** | High-urgency audio broadcast that overrides DND/silent mode, boosts volume to 100%, and auto-plays on locked devices | Parent & Child |

---

## 2. Feature 1: Web Filtering, Category Blocking & Web Insights

### 2.1 Description
Provides granular internet safety: custom domain blocking, wildcard matching, 14 preset categories (e.g. Adult, Gambling, Social Media, Gaming), child browser access violation logging, web browsing trends (Study vs. Entertainment), and automated weekly digest emails.

### 2.2 Endpoints

#### A. Add Blocked Website (`POST /api/v1/websites/:childId`)
- **Role:** Parent
- **Payload:**
```json
{
  "domain": "tiktok.com",
  "category": "SOCIAL_MEDIA",
  "title": "TikTok",
  "isBlocked": true
}
```
- **Response (`201 Created`):**
```json
{
  "meta": { "status": 201, "message": "Website blocked successfully." },
  "data": {
    "website": {
      "id": "e4f5a6b7-c8d9-0123-ef45-6789abcdef01",
      "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
      "domain": "tiktok.com",
      "category": "SOCIAL_MEDIA",
      "isBlocked": true,
      "createdAt": "2026-11-04T10:00:00.000Z"
    }
  }
}
```

#### B. Quick Toggle Domain Block (`PATCH /api/v1/websites/:childId/block`)
- **Role:** Parent
- **Payload:** `{ "domain": "instagram.com", "isBlocked": true }`

#### C. Category Blocking (`PATCH /api/v1/websites/:childId/categories/block`)
- **Role:** Parent
- **Payload:** `{ "category": "GAMBLING", "isBlocked": true }`
- **Supported Preset Categories:**
  `PORN_AND_ADULT`, `GAMBLING`, `SOCIAL_MEDIA`, `GAMING`, `DATING`, `VIOLENCE`, `DRUGS_AND_ALCOHOL`, `WEAPONS`, `CHAT_AND_FORUMS`, `STREAMING_AND_ENTERTAINMENT`, `SHOPPING`, `CRYPTO`, `PIRACY`, `MALWARE_AND_PHISHING`.

#### D. Record Blocked Attempt (`POST /api/v1/websites/attempt`)
- **Role:** Child
- **Payload:**
```json
{
  "domain": "tiktok.com",
  "url": "https://www.tiktok.com/@trending",
  "category": "SOCIAL_MEDIA",
  "browser": "Chrome",
  "attemptedAt": "2026-11-04T14:32:00.000Z"
}
```

#### E. Web Activity Analytics (`GET /api/v1/websites/:childId/analytics?days=7`)
- **Role:** Parent
- **Response:** Top blocked domains, total attempt counts, categorized browsing distribution (e.g. Study vs. Entertainment).

#### F. Send Weekly Safety Digest Email (`POST /api/v1/websites/:childId/digest`)
- **Role:** Parent
- **Payload:** `{ "email": "parent@example.com" }`

---

## 3. Feature 2: Screen Time Management & Routines

### 3.1 Description
Comprehensive device usage control: setting daily maximum screen time, creating bedtime and school hour downtime routines, allowing bonus time or emergency usage, handling child time extension requests, and tracking phone unlocks today.

### 3.2 Endpoints

#### A. Set Daily Screen Time Limit (`POST /api/v1/screen-time/:childId/limit`)
- **Role:** Parent
- **Payload:**
```json
{
  "dailyLimitMinutes": 120,
  "isLimitEnabled": true
}
```

#### B. Grant Bonus Time / Allow Continue (`POST /api/v1/screen-time/:childId/bonus`)
- **Role:** Parent
- **Payload:**
```json
{
  "bonusMinutes": 30,
  "allowContinueToday": false
}
```

#### C. Create Routine (Bedtime / School) (`POST /api/v1/screen-time/:childId/routines`)
- **Role:** Parent
- **Payload:**
```json
{
  "name": "Night Bedtime Routine",
  "type": "BEDTIME",
  "startTime": "21:30",
  "endTime": "06:30",
  "daysOfWeek": [0, 1, 2, 3, 4],
  "isEnabled": true,
  "action": "LOCK_DEVICE"
}
```

#### D. Child Submits Time Request (`POST /api/v1/screen-time/request`)
- **Role:** Child
- **Payload:**
```json
{
  "requestedMinutes": 30,
  "reason": "Need extra time to finish my school homework"
}
```

#### E. Parent Resolves Time Request (`PATCH /api/v1/screen-time/:childId/requests/:requestId`)
- **Role:** Parent
- **Payload:**
```json
{
  "status": "APPROVED",
  "grantedMinutes": 30
}
```

#### F. Sync Screen Time Telemetry (`POST /api/v1/screen-time/telemetry`)
- **Role:** Child
- **Payload:**
```json
{
  "date": "2026-11-04",
  "screenTimeSeconds": 5400,
  "unlockCount": 18
}
```

#### G. Parent Views Screen Time Summary (`GET /api/v1/screen-time/:childId/summary`)
- **Role:** Parent
- **Response:**
```json
{
  "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
  "date": "2026-11-04",
  "allowedMinutesToday": 150,
  "usedMinutesToday": 90,
  "remainingMinutesToday": 60,
  "totalUnlocksToday": 18,
  "isLimitReached": false,
  "activeRoutine": null,
  "isDeviceLocked": false
}
```

---

## 4. Feature 3: Child Device Connectivity (isOnline), Battery & Low Battery Alert

### 4.1 Description
Provides instant live visibility into child device battery health and internet connectivity. Broadcasts changes in real-time and evaluates critical battery warnings ($\le 15\%$ and unplugged).

### 4.2 Endpoints

#### A. Update Online / Connectivity Status (`PUT` / `PATCH` `/api/v1/device/online-status` or `/device/online`)
- **Role:** Child
- **Payload:**
```json
{
  "isOnline": true,
  "networkType": "WIFI",
  "wifiSsid": "Home_5G"
}
```
- **Response (`200 OK`):**
```json
{
  "meta": { "status": 200, "message": "Child device is now marked as online." },
  "data": {
    "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
    "isOnline": true,
    "lastSeenAt": "2026-11-04T16:03:00.000Z"
  }
}
```

#### B. Update Device Battery (`PUT` / `PATCH` `/api/v1/device/battery`)
- **Role:** Child
- **Payload:**
```json
{
  "batteryLevel": 12,
  "isCharging": false,
  "powerSource": "battery"
}
```
- **Server Action:**
  - Persists battery to `DeviceProfile`.
  - Emits `parent:child_battery_updated` to parent room.
  - If `batteryLevel <= 15` and `!isCharging`: Emits `parent:child_low_battery_alert` AND automatically logs a critical alert in the `Notification` table.

---

## 5. Feature 4: Currently Active App (Foreground) & Daily App Screen Time Tracking

### 5.1 Description
Monitors which application is open in the foreground **right now** on the child's device, tracks per-app daily screen time and launch counts, calculates usage percentages, and provides remote app blocking.

### 5.2 Endpoints

#### A. Report Active Foreground App (`POST /api/v1/apps/foreground`)
- **Role:** Child
- **Payload (App Opened):**
```json
{
  "packageName": "com.google.android.youtube",
  "appName": "YouTube",
  "category": "Entertainment",
  "openedAt": "2026-11-04T16:00:00.000Z",
  "isClosed": false
}
```
- **Payload (App Closed / Phone Locked / On Launcher):**
```json
{
  "isClosed": true
}
```

#### B. Sync Cumulative App Usage (`POST /api/v1/apps/usage`)
- **Role:** Child
- **Payload:**
```json
{
  "date": "2026-11-04",
  "apps": [
    { "packageName": "com.google.android.youtube", "appName": "YouTube", "usageSeconds": 3600, "launchCount": 5 },
    { "packageName": "com.instagram.android", "appName": "Instagram", "usageSeconds": 1800, "launchCount": 8 }
  ]
}
```

#### C. Get Currently Active App (`GET /api/v1/apps/:childId/current`)
- **Role:** Parent
- **Response:**
```json
{
  "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
  "currentlyOpenApp": {
    "packageName": "com.google.android.youtube",
    "appName": "YouTube",
    "icon": "https://api.scudokid.com/uploads/com.google.android.youtube.png",
    "category": "Entertainment",
    "isBlocked": false,
    "usageSeconds": 3600,
    "usageMinutes": 60,
    "launchCount": 5,
    "isCurrentlyOpen": true,
    "lastOpenedAt": "2026-11-04T16:00:00.000Z",
    "percentage": 66.7
  },
  "message": "YouTube is currently active."
}
```

#### D. Get Daily App Usage Breakdown (`GET /api/v1/apps/:childId/usage?date=2026-11-04`)
- **Role:** Parent
- **Response:** Ranked list of all apps used today, total usage minutes, percentages, and active status.

#### E. Remotely Block/Unblock App (`PATCH /api/v1/apps/:childId/block`)
- **Role:** Parent
- **Payload:** `{ "packageName": "com.zhiliaoapp.musically", "isBlocked": true }`

---

## 6. Feature 5: Centralized Parent Alerts & Notifications System

### 6.1 Description
A unified notifications feed for parents. Automatically receives and persists critical safety alerts generated by other modules (`LOW_BATTERY`, `WEBSITE_BLOCKED`, `NEW_APP_INSTALLED`, `SCREEN_TIME_REQUEST`, `SYSTEM`). Supports unread badge counters, filtering, single mark-as-read, and mark-all-read.

### 6.2 Endpoints

#### A. Get Alerts & Notifications (`GET /api/v1/notifications` or `/alerts`)
- **Role:** Parent
- **Query Parameters:** `page`, `limit`, `childId`, `isRead`, `severity` (`info`, `warning`, `critical`), `type`.
- **Response (`200 OK`):**
```json
{
  "meta": { "status": 200, "message": "Notifications retrieved successfully." },
  "data": {
    "total": 12,
    "unreadCount": 3,
    "page": 1,
    "limit": 20,
    "totalPages": 1,
    "notifications": [
      {
        "id": "a1b2c3d4-e5f6-7890-abcd-ef1234567890",
        "parentId": "b2c3d4e5-f6a7-8901-bcde-f12345678901",
        "childId": "c8d2e3f4-5678-4321-9876-abcdef012345",
        "type": "LOW_BATTERY",
        "title": "Critical Low Battery Alert",
        "message": "Child phone battery is critically low (12%).",
        "severity": "critical",
        "data": { "batteryLevel": 12, "isCharging": false },
        "isRead": false,
        "readAt": null,
        "createdAt": "2026-11-04T17:00:00.000Z",
        "child": { "id": "c8d2e3f4-5678-4321-9876-abcdef012345", "name": "Alex", "image": null }
      }
    ]
  }
}
```

#### B. Get Unread Count Badge (`GET /api/v1/notifications/unread-count`)
- **Role:** Parent
- **Response:**
```json
{
  "unreadCount": 3,
  "criticalCount": 1,
  "warningCount": 2,
  "message": "Unread notification counts retrieved successfully."
}
```

#### C. Mark Single Notification as Read (`PATCH` / `PUT` `/api/v1/notifications/:id/read`)
- **Role:** Parent

#### D. Mark All Notifications as Read (`PATCH` / `PUT` `/api/v1/notifications/read-all`)
- **Role:** Parent
- **Body / Query:** `{ "childId": "optional-uuid" }`

#### E. Delete Notification (`DELETE /api/v1/notifications/:id`)
- **Role:** Parent

---

## 7. Feature 6: Emergency Voice Note (Auto-Play at Full Volume Over Lock Screen)

### 7.1 Description
Allows parents to send an urgent voice message that overrides the child's silent switch and Do Not Disturb (DND), wakes the device display over the lock screen, boosts the volume to 100% via Android's `STREAM_ALARM`, and auto-plays without requiring child interaction.

### 7.2 Endpoints

#### A. Send Emergency Voice Note (`POST /api/v1/emergency/voice-note`)
- **Role:** Parent
- **Content-Type:** `multipart/form-data` or `application/json`
- **Fields:**
  - `childId`: UUID (Required)
  - `file`: Binary audio file (`.m4a`, `.mp3`, `.wav`, `.webm`, `.ogg`)
  - `durationSeconds`: Integer (e.g. 8)
  - `title`: String (e.g. "Emergency Voice Message from Mom")
  - `message`: Text caption (e.g. "Come home right now!")
  - `overrideSilent`: Boolean (`true`)
  - `volume`: Integer 10–100 (`100`)
- **Response (`201 Created`):**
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
      "message": "Come home right now!",
      "overrideSilent": true,
      "volume": 100,
      "status": "SENT",
      "deliveredAt": null,
      "playedAt": null,
      "createdAt": "2026-11-04T17:25:00.000Z"
    }
  }
}
```

#### B. Get Emergency Voice Notes History (`GET /api/v1/emergency/voice-notes/:childId`)
- **Role:** Parent
- **Response:** Paginated list with delivery timestamps and playback statuses (`SENT`, `DELIVERED`, `PLAYING`, `PLAYED`, `FAILED`).

#### C. Child Reports Playback Progress (`PATCH` / `PUT` `/api/v1/emergency/voice-note/:id/status`)
- **Role:** Child / Parent
- **Payload:** `{ "status": "PLAYED" }` or `{ "status": "FAILED", "failureReason": "Audio hardware error" }`

---

## 8. Real-Time Socket.IO Events Matrix

| Direction | Event Name | Payload Summary |
| :--- | :--- | :--- |
| **Child &rarr; Server** | `device:connectivity` | `{ isOnline, networkType, wifiSsid }` |
| **Child &rarr; Server** | `device:battery` | `{ batteryLevel, isCharging, powerSource }` |
| **Child &rarr; Server** | `device:app_foreground_changed` | `{ packageName, appName, category, openedAt, isClosed }` |
| **Child &rarr; Server** | `device:app_usage_synced` | `{ date, apps: [{ packageName, usageSeconds, launchCount }] }` |
| **Child &rarr; Server** | `device:emergency_vn_acknowledged`| `{ voiceNoteId, status: "DELIVERED" \| "PLAYED" }` |
| **Server &rarr; Parent** | `parent:child_online_status_changed` | `{ childId, isOnline, lastSeenAt, networkType, wifiSsid }` |
| **Server &rarr; Parent** | `parent:child_battery_updated` | `{ childId, batteryLevel, isCharging, isLowBattery }` |
| **Server &rarr; Parent** | `parent:child_low_battery_alert` | `{ childId, batteryLevel, isCharging, message }` |
| **Server &rarr; Parent** | `parent:child_current_app_changed` | `{ childId, childName, currentApp: { ... }, timestamp }` |
| **Server &rarr; Parent** | `parent:child_app_usage_updated` | `{ childId, date, totalUsageSeconds, appsCount }` |
| **Server &rarr; Parent** | `parent:website_blocked_attempt` | `{ childId, domain, category, attemptedAt }` |
| **Server &rarr; Parent** | `parent:screen_time_request` | `{ request: { id, requestedMinutes, reason }, child }` |
| **Server &rarr; Parent** | `parent:notification_received` | Full `NotificationItem` for instant in-app alerts |
| **Server &rarr; Parent** | `parent:notification_read` | `{ id, unreadCount, timestamp }` |
| **Server &rarr; Parent** | `parent:notifications_all_read` | `{ childId, unreadCount, affectedCount }` |
| **Server &rarr; Parent** | `parent:emergency_vn_status_updated` | `{ voiceNoteId, childId, status, playedAt, deliveredAt }` |
| **Server &rarr; Child**  | `device:emergency_voice_note` | `{ voiceNoteId, audioUrl, volume: 100, overrideSilent: true }` |
| **Server &rarr; Child**  | `device:app_blocked` / `unblocked` | `{ packageName, appName, isBlocked }` |
| **Server &rarr; Child**  | `device:website_blocked` / `unblocked`| `{ domain, isBlocked }` |
| **Server &rarr; Child**  | `device:screen_time_limit_updated` | `{ dailyLimitMinutes, isLimitEnabled }` |
| **Server &rarr; Child**  | `device:screen_time_bonus_granted` | `{ bonusMinutes, allowContinueToday }` |

---

## 9. Integration Documentation Guides Created

For step-by-step implementation in front-end and mobile codebases, the following guides have been generated in the project root:

1. **[`PARENT_WEB_DEVICE_STATUS_GUIDE.md`](./PARENT_WEB_DEVICE_STATUS_GUIDE.md)**: Live online badge, battery indicators, low-battery alert modals for Next.js.
2. **[`CHILD_REACT_NATIVE_DEVICE_STATUS_GUIDE.md`](./CHILD_REACT_NATIVE_DEVICE_STATUS_GUIDE.md)**: NetInfo and battery listeners for React Native child app.
3. **[`PARENT_WEB_APP_USAGE_GUIDE.md`](./PARENT_WEB_APP_USAGE_GUIDE.md)**: Currently active foreground app card, daily app screen time progress bars, and block action toggles for Next.js.
4. **[`CHILD_REACT_NATIVE_APP_USAGE_GUIDE.md`](./CHILD_REACT_NATIVE_APP_USAGE_GUIDE.md)**: Android `UsageStatsManager` native bridge, foreground polling, and daily usage sync.
5. **[`PARENT_WEB_EMERGENCY_VN_GUIDE.md`](./PARENT_WEB_EMERGENCY_VN_GUIDE.md)**: Browser `MediaRecorder` audio recording modal, audio waveform, volume slider, and live playback status tracker for Next.js.
6. **[`CHILD_REACT_NATIVE_EMERGENCY_VN_GUIDE.md`](./CHILD_REACT_NATIVE_EMERGENCY_VN_GUIDE.md)**: Android `EmergencyAudioModule.java` using `STREAM_ALARM`, waking the device from Doze mode, and auto-playing over lock screen.
7. **[`REACT_NATIVE_WEB_FILTERING_GUIDE.md`](./REACT_NATIVE_WEB_FILTERING_GUIDE.md)**: Mobile web filtering and browser blocking integration.
8. **[`SCREEN_TIME_INTEGRATION_GUIDE.md`](./SCREEN_TIME_INTEGRATION_GUIDE.md)**: Screen time limits, routines, bonus time, and request approval workflows.

---

## 10. Code Quality & Build Verification
- **TypeScript**: `npm run build` (`tsc`) executed with **0 errors**.
- **ESLint**: `npm run lint` (`eslint src`) executed with **0 errors**.
- **OpenAPI**: Updated in [`src/docs/openapi.spec.json`](./src/docs/openapi.spec.json) (v1.2.0) with valid JSON syntax and full schema definitions.

