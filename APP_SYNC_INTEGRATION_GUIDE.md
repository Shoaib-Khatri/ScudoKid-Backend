# 📱 React Native Integration Guide: Installed Apps Sync & Binary Icon Upload

This document provides complete implementation specifications and sample code for integrating the **Installed Apps Metadata Sync** and **Binary Icon Upload** endpoints in the ScudoKid child mobile application (React Native / Android).

---

## 📑 Table of Contents
1. [Overview & Architecture](#1-overview--architecture)
2. [API Specifications](#2-api-specifications)
   - [API 1: Metadata Sync (`POST /api/v1/apps/sync`)](#api-1-metadata-sync-post-apiv1appssync)
   - [API 2: Binary Icon Upload (`POST /api/v1/apps/icon`)](#api-2-binary-icon-upload-post-apiv1appsicon)
3. [React Native Implementation](#3-react-native-implementation)
   - [Service Layer (`appSyncService.ts`)](#service-layer-appsyncservicets)
   - [React Hook (`useAppSync.ts`)](#react-hook-useappsyncts)
4. [Best Practices for 300+ Apps](#4-best-practices-for-300-apps)
5. [Troubleshooting & Gotchas](#5-troubleshooting--gotchas)

---

## 1. Overview & Architecture

To prevent socket timeouts (`ECONNABORTED`), high memory usage, and massive payload overhead on mobile devices, the synchronization process is divided into two phases:

1. **Phase 1: Metadata Sync (JSON, ~15–40 KB)**
   The child app queries the device for installed apps and uploads only text metadata (`packageName`, `appName`, `versionName`, etc.).
   The backend reconciles the database, checks its server-side icon cache (`uploads/icons/`), and responds with a list of `missingIcons` (package names that do not yet have an icon on the server). Background Android OS system services are automatically excluded from `missingIcons`.

2. **Phase 2: Binary Icon Upload (Multipart/Form-Data, ~15–30 KB per icon)**
   The child app uploads icons **only for the packages listed in `missingIcons`**. Common apps (e.g., WhatsApp, YouTube, Chrome, Instagram) are already cached permanently on the server from past syncs, so the child device only uploads a small handful of unique icons.

```mermaid
sequenceDiagram
    autonumber
    participant RN as React Native Child App
    participant OS as Android OS (PackageManager)
    participant API as ScudoKid Backend

    RN->>OS: Query installed packages
    OS-->>RN: Installed applications list
    
    Note over RN: Prepare lightweight JSON (~15-40 KB)
    RN->>API: POST /api/v1/apps/sync (apps: [ { packageName, appName, ... } ])
    Note over API: Reconciles DB & checks uploads/icons/ disk cache
    API-->>RN: 201 Created { missingIcons: ["com.rare.game", ...] }

    alt missingIcons is empty []
        Note over RN: All icons already cached on server! Sync complete.
    else missingIcons has items
        loop For each package in missingIcons
            RN->>OS: Extract icon drawable to temporary cache file
            RN->>API: POST /api/v1/apps/icon (multipart/form-data: packageName + icon file)
            API-->>RN: 200 OK { iconUrl: "/uploads/icons/com_rare_game.png" }
        end
    end
```

---

## 2. API Specifications

### API 1: Metadata Sync (`POST /api/v1/apps/sync`)

Synchronizes the inventory of installed applications on the child device.

- **Endpoint:** `{{BASE_URL}}/api/v1/apps/sync`
- **Method:** `POST`
- **Authentication:** Bearer Token (Child JWT)
- **Headers:**
  ```http
  Authorization: Bearer <CHILD_JWT_TOKEN>
  Content-Type: application/json
  ```

#### Request Body
```json
{
  "apps": [
    {
      "packageName": "com.whatsapp",
      "appName": "WhatsApp",
      "versionName": "2.24.1.6",
      "versionCode": 240106,
      "category": "Communication",
      "isSystemApp": false,
      "installedAt": "2026-01-15T10:30:00.000Z"
    },
    {
      "packageName": "com.rare.game",
      "appName": "Rare Game",
      "versionName": "1.0.0",
      "versionCode": 1,
      "category": "Game",
      "isSystemApp": false,
      "installedAt": "2026-03-20T14:00:00.000Z"
    }
  ]
}
```

#### Request Fields
| Field | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `apps` | `array` | Yes | List of installed apps (1 to 1000 items). |
| `apps[].packageName` | `string` | Yes | Unique Android package identifier (e.g. `com.whatsapp`). |
| `apps[].appName` | `string` | Yes | User-facing display name. |
| `apps[].versionName` | `string` | No | App version string. |
| `apps[].versionCode` | `number` | No | App version code integer. |
| `apps[].category` | `string` | No | App store category if available. |
| `apps[].isSystemApp` | `boolean`| No | Whether it is a pre-installed OEM system package. Defaults to `false`. |
| `apps[].installedAt` | `string` | No | ISO 8601 date timestamp. |

#### Response (`201 Created`)
```json
{
  "meta": {
    "status": 201,
    "message": "Installed apps synced successfully."
  },
  "data": {
    "childId": "3eb0225d-ea43-437c-8f1b-129a875f8d17",
    "total": 120,
    "added": 120,
    "updated": 0,
    "removed": 0,
    "missingIcons": [
      "com.rare.game"
    ],
    "message": "Installed apps synced successfully."
  }
}
```

---

### API 2: Binary Icon Upload (`POST /api/v1/apps/icon`)

Uploads a single application icon as raw binary using `multipart/form-data`.

- **Endpoint:** `{{BASE_URL}}/api/v1/apps/icon`
- **Method:** `POST`
- **Authentication:** Bearer Token (Child JWT)
- **Headers:**
  ```http
  Authorization: Bearer <CHILD_JWT_TOKEN>
  Content-Type: multipart/form-data
  ```

#### Form-Data Fields
| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `packageName` | Text (`string`) | Yes | Package identifier (e.g. `com.rare.game`). |
| `icon` | File (`binary`) | Yes | Binary image (`image/png`, `image/jpeg`, or `image/webp`). Max 5 MB. |

#### Response (`200 OK`)
```json
{
  "meta": {
    "status": 200,
    "message": "Icon for com.rare.game uploaded successfully."
  },
  "data": {
    "packageName": "com.rare.game",
    "iconUrl": "/uploads/icons/com_rare_game.png",
    "message": "Icon for com.rare.game uploaded successfully."
  }
}
```

---

## 3. React Native Implementation

### Service Layer (`src/services/appSyncService.ts`)

```typescript
import axios from 'axios';
import { Platform } from 'react-native';

const BASE_URL = 'http://192.168.0.105:5000/api/v1'; // Replace with your API host

export interface IAppMetadata {
  packageName: string;
  appName: string;
  versionName?: string;
  versionCode?: number;
  category?: string;
  isSystemApp?: boolean;
  installedAt?: string;
}

export interface ISyncResult {
  childId: string;
  total: number;
  added: number;
  updated: number;
  removed: number;
  missingIcons: string[];
  message: string;
}

/**
 * 1. Synchronizes the app metadata list (Pure JSON, < 50 KB).
 */
export const syncAppMetadata = async (
  token: string,
  apps: IAppMetadata[]
): Promise<ISyncResult> => {
  const payload = {
    apps: apps.map((app) => ({
      packageName: app.packageName.trim(),
      appName: app.appName.trim(),
      versionName: app.versionName || undefined,
      versionCode: typeof app.versionCode === 'number' ? app.versionCode : undefined,
      category: app.category || undefined,
      isSystemApp: Boolean(app.isSystemApp),
      installedAt: app.installedAt || new Date().toISOString(),
    })),
  };

  const response = await axios.post(`${BASE_URL}/apps/sync`, payload, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    timeout: 20000,
  });

  return response.data.data;
};

/**
 * 2. Uploads a single missing app icon in binary format.
 */
export const uploadAppIcon = async (
  token: string,
  packageName: string,
  localFileUri: string
): Promise<string> => {
  const formData = new FormData();

  formData.append('packageName', packageName);

  // React Native file attachment format
  const safeFilename = `${packageName.replace(/[^a-zA-Z0-9._-]/g, '_')}.png`;
  formData.append('icon', {
    uri: Platform.OS === 'android' ? localFileUri : localFileUri.replace('file://', ''),
    name: safeFilename,
    type: 'image/png',
  } as any);

  const response = await axios.post(`${BASE_URL}/apps/icon`, formData, {
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'multipart/form-data',
    },
    timeout: 30000,
  });

  return response.data.data.iconUrl;
};

/**
 * 3. Master Orchestrator: Runs the 2-step synchronization workflow.
 * 
 * @param token Child JWT token
 * @param getInstalledApps Function to fetch installed apps from Android
 * @param getAppIconUri Function that extracts and saves an app's icon to a temporary cache file and returns file:/// URI
 */
export const performFullAppSync = async (
  token: string,
  getInstalledApps: () => Promise<IAppMetadata[]>,
  getAppIconUri: (packageName: string) => Promise<string | null>
): Promise<void> => {
  try {
    console.log('[Sync] Step 1: Gathering installed applications...');
    const allApps = await getInstalledApps();

    console.log(`[Sync] Step 2: Uploading metadata for ${allApps.length} applications...`);
    const result = await syncAppMetadata(token, allApps);

    console.log(`[Sync] Metadata synced! Server reports ${result.missingIcons.length} missing icons.`);

    if (!result.missingIcons || result.missingIcons.length === 0) {
      console.log('[Sync] All icons are already cached on the server. Complete!');
      return;
    }

    console.log(`[Sync] Step 3: Uploading ${result.missingIcons.length} missing icons in background...`);
    
    // Process icon uploads in small concurrent batches (e.g. 3 at a time)
    const CONCURRENCY = 3;
    for (let i = 0; i < result.missingIcons.length; i += CONCURRENCY) {
      const batch = result.missingIcons.slice(i, i + CONCURRENCY);

      await Promise.allSettled(
        batch.map(async (pkg) => {
          try {
            const iconUri = await getAppIconUri(pkg);
            if (iconUri) {
              await uploadAppIcon(token, pkg, iconUri);
              console.log(`[Sync] ✓ Icon uploaded for ${pkg}`);
            }
          } catch (err: any) {
            console.warn(`[Sync] ✗ Failed icon upload for ${pkg}:`, err?.message);
          }
        })
      );
    }

    console.log('[Sync] Full synchronization workflow finished!');
  } catch (error: any) {
    console.error('[Sync] Sync failed:', error?.response?.data || error.message);
    throw error;
  }
};
```

---

### React Hook (`src/hooks/useAppSync.ts`)

```typescript
import { useState, useCallback } from 'react';
import { performFullAppSync, IAppMetadata } from '../services/appSyncService';

interface UseAppSyncProps {
  token: string;
  getInstalledApps: () => Promise<IAppMetadata[]>;
  getAppIconUri: (packageName: string) => Promise<string | null>;
}

export const useAppSync = ({ token, getInstalledApps, getAppIconUri }: UseAppSyncProps) => {
  const [isSyncing, setIsSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const triggerSync = useCallback(async () => {
    if (isSyncing) return;
    setIsSyncing(true);
    setError(null);

    try {
      await performFullAppSync(token, getInstalledApps, getAppIconUri);
    } catch (err: any) {
      setError(err?.message || 'Failed to sync installed apps');
    } finally {
      setIsSyncing(false);
    }
  }, [token, isSyncing, getInstalledApps, getAppIconUri]);

  return { triggerSync, isSyncing, error };
};
```

---

## 4. Best Practices for 300+ Apps

1. **Excluding System Apps on the Client Side:**
   Android's `PackageManager` lists 200+ hidden OS daemons (e.g., `com.android.keychain`, `com.android.providers.telephony`).
   Filter them in your native Java/Kotlin module before passing to JS:
   ```java
   boolean isSystem = (appInfo.flags & ApplicationInfo.FLAG_SYSTEM) != 0;
   // Only query icons for user apps:
   if (!isSystem || packageManager.getLaunchIntentForPackage(packageName) != null) {
       // user-visible app
   }
   ```
   *Note: Even if you send system apps, the backend will automatically filter them out of `missingIcons`.*

2. **Deduplication (Global Cache):**
   When any child uploads an icon for `com.whatsapp`, the backend caches it permanently under `/uploads/icons/com_whatsapp.png`. Subsequent syncs from this device or other devices will see it already cached and **will not request it again**.

3. **Background Execution:**
   Execute `performFullAppSync` inside an Android WorkManager or Headless JS task. This ensures sync runs smoothly even if the app is backgrounded and will not drop connections.

---

## 5. Troubleshooting & Gotchas

| Issue | Cause | Fix |
| :--- | :--- | :--- |
| `request aborted / ECONNABORTED` | Sending Base64 icons in JSON | **Do not send Base64 icons in `/apps/sync`**. Send pure metadata only. |
| `Network Error` on `POST /apps/icon` | Incorrect `FormData` structure | Ensure you format the file as `{ uri, name, type: 'image/png' }`. |
| `File upload error / Multer unexpected field` | Field name mismatch | Use field name `icon` (or `image`). |
| Missing permissions | Android 11+ Package Visibility | Add `<uses-permission android:name="android.permission.QUERY_ALL_PACKAGES"/>` to `AndroidManifest.xml`. |
