# 🌐 Remote Website Blocking & Enforcement Integration Guide

> **Target Platform**: React Native (Android Native Service & iOS)  
> **Backend Base URL**: `/api/v1`  
> **Auth Roles**: `parent` (Rule Manager & Alert Receiver) / `child` (Policy Enforcement & Attempt Reporter)

---

## 📑 Table of Contents
1. [Architecture & Philosophy](#1-architecture--philosophy)
2. [Dual-Channel Delivery Pipeline](#2-dual-channel-delivery-pipeline)
3. [API Endpoints Specification](#3-api-endpoints-specification)
   - [1. Add / Configure Blocked Website (`POST /api/v1/websites/:childId`)](#1-add--configure-blocked-website-post-apiv1websiteschildid)
   - [2. Quick Toggle Domain Block (`PATCH /api/v1/websites/:childId/block`)](#2-quick-toggle-domain-block-patch-apiv1websiteschildidblock)
   - [3. Update Website Rule (`PATCH /api/v1/websites/:childId/:websiteId`)](#3-update-website-rule-patch-apiv1websiteschildidwebsiteid)
   - [4. Delete Website Rule (`DELETE /api/v1/websites/:childId/:websiteId`)](#4-delete-website-rule-delete-apiv1websiteschildidwebsiteid)
   - [5. Parent List Child Websites (`GET /api/v1/websites/:childId`)](#5-parent-list-child-websites-get-apiv1websiteschildid)
   - [6. Child Fetch Blocked Domains (`GET /api/v1/websites`)](#6-child-fetch-blocked-domains-get-apiv1websites)
   - [7. Child Unified Policies Sync (`GET /api/v1/child/policies`)](#7-child-unified-policies-sync-get-apiv1childpolicies)
   - [8. Child Report Blocked Attempt (`POST /api/v1/websites/attempt`)](#8-child-report-blocked-attempt-post-apiv1websitesattempt)
   - [9. Parent List Blocked Attempts (`GET /api/v1/websites/:childId/attempts`)](#9-parent-list-blocked-attempts-get-apiv1websiteschildidattempts)
   - [10. List Categories (`GET /api/v1/websites/:childId/categories`)](#10-list-categories-get-apiv1websiteschildidcategories)
   - [11. Add Custom Category (`POST /api/v1/websites/:childId/categories`)](#11-add-custom-category-post-apiv1websiteschildidcategories)
   - [12. Toggle Category Block (`PATCH /api/v1/websites/:childId/categories/block`)](#12-toggle-category-block-patch-apiv1websiteschildidcategoriesblock)
   - [13. Delete Custom Category (`DELETE /api/v1/websites/:childId/categories/:categoryId`)](#13-delete-custom-category-delete-apiv1websiteschildidcategoriescategoryid)
   - [14. Web Activity & Insights Dashboard (`GET /api/v1/websites/:childId/analytics`)](#14-web-activity--insights-dashboard-get-apiv1websiteschildidanalytics)
   - [15. Trigger Weekly Digest Email (`POST /api/v1/websites/:childId/digest`)](#15-trigger-weekly-digest-email-post-apiv1websiteschildiddigest)
4. [Real-Time WebSocket & Socket.IO Specifications](#4-real-time-websocket--socketio-specifications)
5. [Client Enforcement Architectures](#5-client-enforcement-architectures)
   - [Option A: Native Android Accessibility Service (Browser URL Inspection)](#option-a-native-android-accessibility-service-browser-url-inspection)
   - [Option B: Local Android VpnService (DNS Sinkhole / Domain Packet Filter)](#option-b-local-android-vpnservice-dns-sinkhole--domain-packet-filter)
6. [Offline & Doze Mode Resilience](#6-offline--doze-mode-resilience)

---

## 1. Architecture & Philosophy

### Core Rule of Parental Web Filtering
> **Enforcement must happen locally on the child's device in zero milliseconds.**
>
> Browsing sessions cannot wait for remote network HTTP queries every time a child navigates to a URL. The list of blocked domains is cached natively in fast local storage (`MMKV`, `SharedPreferences`, or SQLite). The backend dispatches updates through a **Dual-Channel Delivery Pipeline** (Instant WebSocket + High-Priority Silent FCM Push).
>
> When the child device detects navigation to a blocked website, it:
> 1. Immediately halts navigation or overlays a blocking screen.
> 2. Dispatches a report back to the backend (`POST /api/v1/websites/attempt` or Socket `website:access_attempt`).
> 3. The backend alerts the parent via real-time WebSocket (`parent:website_blocked_attempt`) and logs the attempt.

```
┌─────────────────┐                      ┌────────────────────┐                      ┌──────────────────────┐
│   Parent App    │                      │  ScudoKid Backend  │                      │     Child Device     │
└────────┬────────┘                      └─────────┬──────────┘                      └──────────┬───────────┘
         │                                         │                                            │
         │─── 1. POST /websites/:childId ─────────►│                                            │
         │    { domain: "youtube.com" }            │── 2. Persist in PostgreSQL                 │
         │                                         │      (isBlocked = true)                    │
         │                                         │                                            │
         │                                         ├─► 3a. Socket.IO (Instant if Awake) ───────►│ Update Native
         │                                         │                                            │ Local Cache
         │                                         └─► 3b. High-Priority Silent FCM Push ──────►│ (Wakes Doze Mode)
         │                                                 (Google Cloud Queue with TTL)        │
         │                                                                                      │
         │                                                                                      │ 4. Child tries to
         │                                                                                      │    open youtube.com
         │                                                                                      │ 5. Local Blocker halts
         │                                                                                      │    browser & shows overlay
         │                                         │◄── 6. Socket: website:access_attempt ──────┤
         │                                         │   (or POST /websites/attempt)              │
         │                                         │── 7. Save to website_access_logs           │
         │◄── 8. parent:website_blocked_attempt ───┤                                            │
```

---

## 2. Dual-Channel Delivery Pipeline

1. **Active Foreground Socket**: If the child device is awake with an active socket connection, rules update within milliseconds.
2. **High-Priority Silent FCM Push**: If the screen is off or in Android Doze mode, Google Play Services delivers a background data push (`BLOCK_WEBSITE` or `UNBLOCK_WEBSITE`), waking up the background receiver to update local rules before the child next opens their browser.
3. **Startup Boot Reconciliation**: On boot or network reconnection, the child app calls `GET /api/v1/child/policies` or `GET /api/v1/websites` to sync all active blocked domains.

---

## 3. API Endpoints Specification

### 1. Add / Configure Blocked Website (`POST /api/v1/websites/:childId`)
Adds a domain or website to the child's blocklist. Automatically normalizes domains (e.g. `https://www.youtube.com/watch?v=1` becomes `youtube.com`).

* **Method**: `POST`
* **Path**: `/api/v1/websites/:childId`
* **Auth**: Bearer `<PARENT_JWT>`
* **Request Body**:
```json
{
  "domain": "youtube.com",
  "title": "YouTube",
  "category": "Entertainment",
  "url": "https://www.youtube.com",
  "isBlocked": true
}
```
* **Response `(201 Created)`**:
```json
{
  "status": "success",
  "message": "Website youtube.com was blocked successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "website": {
      "id": "e2fa9055-1f63-4ce4-8e10-38827fa6c2b1",
      "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
      "domain": "youtube.com",
      "url": "https://www.youtube.com",
      "title": "YouTube",
      "category": "Entertainment",
      "isBlocked": true,
      "blockedAt": "2026-11-04T08:45:00.000Z",
      "createdAt": "2026-11-04T08:45:00.000Z",
      "updatedAt": "2026-11-04T08:45:00.000Z"
    }
  }
}
```

---

### 2. Quick Toggle Domain Block (`PATCH /api/v1/websites/:childId/block`)
Quickly toggle blocking on or off for a domain without needing the rule UUID.

* **Method**: `PATCH`
* **Path**: `/api/v1/websites/:childId/block`
* **Auth**: Bearer `<PARENT_JWT>`
* **Request Body**:
```json
{
  "domain": "tiktok.com",
  "isBlocked": true
}
```
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Website tiktok.com was blocked successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "website": {
      "id": "9ac18080-d021-4f11-9a74-d2e8b28cf998",
      "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
      "domain": "tiktok.com",
      "title": "tiktok.com",
      "category": "General",
      "isBlocked": true,
      "blockedAt": "2026-11-04T08:46:00.000Z"
    }
  }
}
```

---

### 3. Update Website Rule (`PATCH /api/v1/websites/:childId/:websiteId`)
Updates custom name, category, or block status for an existing rule.

* **Method**: `PATCH`
* **Path**: `/api/v1/websites/:childId/:websiteId`
* **Auth**: Bearer `<PARENT_JWT>`
* **Request Body**:
```json
{
  "title": "YouTube Kids Only",
  "category": "Video Streaming",
  "isBlocked": false
}
```

---

### 4. Delete Website Rule (`DELETE /api/v1/websites/:childId/:websiteId`)
Completely deletes a rule from the child's configuration and instructs the child device to remove the block locally.

* **Method**: `DELETE`
* **Path**: `/api/v1/websites/:childId/:websiteId`
* **Auth**: Bearer `<PARENT_JWT>`

---

### 5. Parent List Child Websites (`GET /api/v1/websites/:childId`)
Returns all website blocking rules configured for a child.

* **Method**: `GET`
* **Path**: `/api/v1/websites/:childId`
* **Auth**: Bearer `<PARENT_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Configured websites retrieved successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "total": 2,
    "websites": [
      {
        "id": "e2fa9055-1f63-4ce4-8e10-38827fa6c2b1",
        "domain": "youtube.com",
        "title": "YouTube",
        "category": "Entertainment",
        "isBlocked": true,
        "blockedAt": "2026-11-04T08:45:00.000Z"
      }
    ]
  }
}
```

---

### 6. Child Fetch Blocked Domains (`GET /api/v1/websites`)
Lightweight endpoint for child devices to retrieve active blocked domains.

* **Method**: `GET`
* **Path**: `/api/v1/websites`
* **Auth**: Bearer `<CHILD_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Active blocked domains retrieved successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "total": 3,
    "blockedDomains": ["youtube.com", "tiktok.com", "roblox.com"]
  }
}
```

---

### 7. Child Unified Policies Sync (`GET /api/v1/child/policies`)
Full enforcement sync endpoint containing lock status, blocked apps, and blocked websites.

* **Method**: `GET`
* **Path**: `/api/v1/child/policies`
* **Auth**: Bearer `<CHILD_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Active child policies retrieved successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "isDeviceLocked": false,
    "deviceLockedAt": null,
    "deviceLockReason": null,
    "blockedPackages": ["com.zhiliaoapp.musically", "com.instagram.android"],
    "totalBlocked": 2,
    "blockedWebsites": ["youtube.com", "tiktok.com", "roblox.com"],
    "totalBlockedWebsites": 3
  }
}
```

---

### 8. Child Report Blocked Attempt (`POST /api/v1/websites/attempt`)
When the child tries to visit a blocked website on their phone, the device blocks it locally and calls this endpoint to notify the parent and save an audit log.

* **Method**: `POST`
* **Path**: `/api/v1/websites/attempt`
* **Auth**: Bearer `<CHILD_JWT>`
* **Request Body**:
```json
{
  "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
  "domain": "youtube.com",
  "browser": "Google Chrome",
  "attemptedAt": "2026-11-04T08:50:00.000Z"
}
```
* **Response `(201 Created)`**:
```json
{
  "status": "success",
  "message": "Attempt to visit youtube.com recorded and parent notified.",
  "data": {
    "attempt": {
      "id": "31b19a12-88f2-49ee-b148-18e474ca8f5a",
      "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
      "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
      "domain": "youtube.com",
      "browser": "Google Chrome",
      "action": "BLOCKED",
      "attemptedAt": "2026-11-04T08:50:00.000Z"
    }
  }
}
```

---

### 9. Parent List Blocked Attempts (`GET /api/v1/websites/:childId/attempts`)
Parent views audit logs of blocked website access attempts.

* **Method**: `GET`
* **Path**: `/api/v1/websites/:childId/attempts?page=1&limit=20`
* **Auth**: Bearer `<PARENT_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Website access attempts retrieved successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "total": 12,
    "page": 1,
    "limit": 20,
    "attempts": [
      {
        "id": "31b19a12-88f2-49ee-b148-18e474ca8f5a",
        "url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "domain": "youtube.com",
        "browser": "Google Chrome",
        "action": "BLOCKED",
        "attemptedAt": "2026-11-04T08:50:00.000Z"
      }
    ]
  }
}
```

---

### 10. List Categories (`GET /api/v1/websites/:childId/categories`)
Returns all categories (system presets: Adult, Gambling, Social Media, Gaming, etc., and any custom categories created by the parent) with their current `isBlocked` status and domain count.

* **Method**: `GET`
* **Path**: `/api/v1/websites/:childId/categories`
* **Auth**: Bearer `<PARENT_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Categories retrieved successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "total": 6,
    "blockedCount": 2,
    "categories": [
      {
        "id": "adult-&-explicit",
        "name": "Adult & Explicit",
        "description": "Pornography, mature content, and sexually explicit websites",
        "isBlocked": true,
        "isCustom": false,
        "domainCount": 10
      },
      {
        "id": "gambling-&-betting",
        "name": "Gambling & Betting",
        "description": "Online casinos, sports betting, and lottery platforms",
        "isBlocked": true,
        "isCustom": false,
        "domainCount": 10
      },
      {
        "id": "social-media",
        "name": "Social Media",
        "description": "Social networking, feeds, and messaging platforms",
        "isBlocked": false,
        "isCustom": false,
        "domainCount": 10
      }
    ]
  }
}
```

---

### 11. Add Custom Category (`POST /api/v1/websites/:childId/categories`)
Parent creates a custom category with optional initial domain names.

* **Method**: `POST`
* **Path**: `/api/v1/websites/:childId/categories`
* **Auth**: Bearer `<PARENT_JWT>`
* **Request Body**:
```json
{
  "name": "Anime & Manga",
  "description": "Anime streaming and manga reader websites",
  "isBlocked": true,
  "domains": ["crunchyroll.com", "myanimelist.net", "viz.com"]
}
```

---

### 12. Toggle Category Block (`PATCH /api/v1/websites/:childId/categories/block`)
Quickly blocks or unblocks an entire category (presets like "Social Media" or custom categories). Automatically synchronizes and blocks/unblocks all underlying domains.

* **Method**: `PATCH`
* **Path**: `/api/v1/websites/:childId/categories/block`
* **Auth**: Bearer `<PARENT_JWT>`
* **Request Body**:
```json
{
  "name": "Social Media",
  "isBlocked": true
}
```

---

### 13. Delete Custom Category (`DELETE /api/v1/websites/:childId/categories/:categoryId`)
Deletes a custom category rule. (System preset categories cannot be deleted, but can be unblocked).

* **Method**: `DELETE`
* **Path**: `/api/v1/websites/:childId/categories/:categoryId`
* **Auth**: Bearer `<PARENT_JWT>`

---

### 14. Web Activity & Insights Dashboard (`GET /api/v1/websites/:childId/analytics`)
Returns aggregated metrics for the parent app insights dashboard:
* Top blocked website attempts with counts
* 7-day daily trend bar chart data
* Category breakdown with percentage share
* Most active browser & peak attempt hour
* Highlight headline: *"Child tried to visit TikTok 14 times today."*

* **Method**: `GET`
* **Path**: `/api/v1/websites/:childId/analytics?timeframe=today` *(options: `today`, `week`, `month`, `all`)*
* **Auth**: Bearer `<PARENT_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Web activity analytics generated successfully.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "analytics": {
      "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
      "timeframe": "Today",
      "totalBlockedAttempts": 18,
      "topBlockedAttempts": [
        {
          "domain": "tiktok.com",
          "count": 14,
          "category": "Social Media",
          "lastAttemptedAt": "2026-11-04T08:50:00.000Z"
        },
        {
          "domain": "roblox.com",
          "count": 4,
          "category": "Gaming & Streaming",
          "lastAttemptedAt": "2026-11-04T07:30:00.000Z"
        }
      ],
      "headline": "Leo tried to visit tiktok.com 14 times (Today).",
      "browsingTrends": [
        { "date": "2026-10-29", "dayName": "Thu", "count": 2 },
        { "date": "2026-10-30", "dayName": "Fri", "count": 5 },
        { "date": "2026-11-04", "dayName": "Wed", "count": 18 }
      ],
      "categoryBreakdown": [
        { "category": "Social Media", "count": 14, "percentage": 78 },
        { "category": "Gaming & Streaming", "count": 4, "percentage": 22 }
      ],
      "mostActiveBrowser": "Google Chrome",
      "peakHour": "3:00 PM - 4:00 PM"
    }
  }
}
```

---

### 15. Trigger Weekly Digest Email (`POST /api/v1/websites/:childId/digest`)
Sends a weekly safety summary email to the parent's registered email address with the styled ScudoKid web digest template.

* **Method**: `POST`
* **Path**: `/api/v1/websites/:childId/digest`
* **Auth**: Bearer `<PARENT_JWT>`
* **Response `(200 OK)`**:
```json
{
  "status": "success",
  "message": "Weekly safety digest sent successfully to parent@example.com.",
  "data": {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "childName": "Leo",
    "emailSentTo": "parent@example.com",
    "period": "Past 7 Days",
    "totalBlockedAttempts": 26,
    "topAttemptedDomain": "tiktok.com",
    "message": "Weekly safety digest sent successfully to parent@example.com."
  }
}
```

---

## 4. Real-Time WebSocket & Socket.IO Specifications

### 1. Server ➔ Child Device
* **`device:website_blocked`**
  ```json
  {
    "websiteId": "e2fa9055-1f63-4ce4-8e10-38827fa6c2b1",
    "domain": "youtube.com",
    "url": "https://www.youtube.com",
    "title": "YouTube",
    "isBlocked": true,
    "timestamp": "2026-11-04T08:45:00.000Z"
  }
  ```
* **`device:website_unblocked`**
  ```json
  {
    "websiteId": "e2fa9055-1f63-4ce4-8e10-38827fa6c2b1",
    "domain": "youtube.com",
    "isBlocked": false,
    "timestamp": "2026-11-04T08:47:00.000Z"
  }
  ```

### 2. Child Device ➔ Server
* **`website:access_attempt`** (Real-time attempt notification)
  ```javascript
  socket.emit("website:access_attempt", {
    url: "https://youtube.com",
    domain: "youtube.com",
    browser: "Google Chrome",
    attemptedAt: new Date().toISOString()
  }, (ack) => {
    console.log("Attempt acknowledged by backend:", ack.success);
  });
  ```

### 3. Server ➔ Parent App
* **`parent:website_blocked_attempt`**
  ```json
  {
    "childId": "b182cb05-c419-482f-87e2-cfdf29bb88ff",
    "childName": "Leo",
    "url": "https://www.youtube.com",
    "domain": "youtube.com",
    "browser": "Google Chrome",
    "attemptedAt": "2026-11-04T08:50:00.000Z",
    "message": "Leo tried to visit blocked website: youtube.com"
  }
  ```

---

## 5. Client Enforcement Architectures

### Option A: Native Android Accessibility Service (Browser URL Inspection)
Android's `AccessibilityService` inspects the active browser window in Chrome, Samsung Internet, Firefox, Edge, etc.:
1. Listen to `AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED` or `TYPE_VIEW_TEXT_CHANGED`.
2. Extract the text value from the URL bar (e.g. `com.android.chrome:id/url_bar`).
3. Clean the domain using a domain extraction utility.
4. Check if the domain exists in the local blocked set.
5. If blocked:
   - Perform a native Back button action (`GLOBAL_ACTION_BACK`) or launch a full-screen `BlockedWebsiteActivity` overlay.
   - Emit `website:access_attempt` via Socket.IO or `POST /api/v1/websites/attempt`.

### Option B: Local Android `VpnService` (DNS Sinkhole / Domain Packet Filter)
A local loopback VPN service intercepts DNS queries on port 53:
1. When a browser resolves `youtube.com`, the VPN service inspects the DNS question header.
2. If the domain matches a blocked entry, the local DNS server replies with `127.0.0.1` (NXDOMAIN / Sinkhole) or drops the packet.
3. The VPN service sends a notification to the React Native layer to dispatch `POST /api/v1/websites/attempt`.
4. Benefit: Works system-wide across all browsers, web views, and apps without requiring Accessibility permissions.

---

## 6. Offline & Doze Mode Resilience

| Scenario | Behavior |
|---|---|
| **Child phone is in Doze Mode (screen off)** | High-priority silent FCM push (`BLOCK_WEBSITE`) wakes the background handler to write the domain to local storage. By the time the screen is turned on, the rule is already enforced. |
| **Child phone is powered off** | FCM stores the push message with TTL in Google's cloud queue. When powered on, the push is delivered. As a safeguard, `GET /api/v1/child/policies` reconciles all rules on device boot (`BOOT_COMPLETED`). |
| **Device is Offline (Airplane Mode)** | Existing rules remain active in the local cache on the device hardware. Blocked attempts are queued in a local SQLite table and flushed to `/api/v1/websites/attempt` when connection resumes. |

