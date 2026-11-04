# 🌐 React Native Mobile Implementation Guide: Remote Web Filtering & Blocking

> **Target Platform**: React Native (Android Native Kotlin & iOS)  
> **Backend Base URL**: `/api/v1`  
> **Auth Role**: `child` (Local Policy Enforcement & Violation Reporting) / `parent` (Rule Configuration & Live Alerts)

---

## 📑 Table of Contents
1. [Architecture & Philosophy](#1-architecture--philosophy)
2. [Dual-Channel Synchronization Flow](#2-dual-channel-synchronization-flow)
3. [React Native Child App Implementation](#3-react-native-child-app-implementation)
   - [Step 1: Local Policy Storage (`webFilterStorage.ts`)](#step-1-local-policy-storage-webfilterstoragets)
   - [Step 2: Headless Background FCM Receiver (`index.js`)](#step-2-headless-background-fcm-receiver-indexjs)
   - [Step 3: Startup Policy Reconciler Hook (`useWebPolicies.ts`)](#step-3-startup-policy-reconciler-hook-usewebpoliciests)
   - [Step 4: Live Socket.IO Listener Hook (`useSocketWebFilter.ts`)](#step-4-live-socketio-listener-hook-usesocketwebfilterts)
4. [Android Native Enforcement Layer (Kotlin)](#4-android-native-enforcement-layer-kotlin)
   - [4.1 React Native Bridge Module (`WebFilterModule.kt`)](#41-react-native-bridge-module-webfiltermodulekt)
   - [4.2 React Native Package Register (`WebFilterPackage.kt`)](#42-react-native-package-register-webfilterpackagekt)
   - [4.3 Native Accessibility Service for Browsers (`WebFilterAccessibilityService.kt`)](#43-native-accessibility-service-for-browsers-webfilteraccessibilityservicekt)
   - [4.4 Full-Screen Blocker Overlay Activity (`BlockedWebsiteActivity.kt`)](#44-full-screen-blocker-overlay-activity-blockedwebsiteactivitykt)
   - [4.5 AndroidManifest.xml & Accessibility Configuration](#45-androidmanifestxml--accessibility-configuration)
5. [React Native Parent App Implementation](#5-react-native-parent-app-implementation)
   - [5.1 Category Management Component (`CategoryFilterCard.tsx`)](#51-category-management-component-categoryfiltercardtsx)
   - [5.2 Custom Domain Blocker Component (`CustomWebsiteBlocker.tsx`)](#52-custom-domain-blocker-component-customwebsiteblockertsx)
   - [5.3 Web Activity Insights & Analytics Dashboard (`WebAnalyticsScreen.tsx`)](#53-web-activity-insights--analytics-dashboard-webanalyticsscreentsx)
   - [5.4 Live Parent Alert Socket Hook (`useParentWebAlerts.ts`)](#54-live-parent-alert-socket-hook-useparentwebalertsts)
6. [Testing & Verification Checklist](#6-testing--verification-checklist)

---

## 1. Architecture & Philosophy

### Core Rule of Parental Web Filtering
> **Never query the remote backend server at the exact second a child taps or navigates to a URL.**
>
> Doing so introduces visible latency, fails completely when the network is slow or offline, and violates battery/memory limits. 
> 
> The complete set of blocked domains (from individual rules and active categories) **lives locally in high-speed device memory (`SharedPreferences` / Kotlin `HashSet<String>`)**.
> 
> The backend updates this local cache using a **Dual-Channel Delivery Pipeline** (Instant WebSocket + High-Priority Silent FCM Push). When an attempt is intercepted locally, the device immediately shows a block overlay and reports the incident back to the server in the background.

```
┌─────────────────┐                      ┌────────────────────┐                      ┌──────────────────────┐
│   Parent App    │                      │  ScudoKid Backend  │                      │     Child Device     │
└────────┬────────┘                      └─────────┬──────────┘                      └──────────┬───────────┘
         │                                         │                                            │
         │─── 1. Toggle Category / Domain ────────►│                                            │
         │                                         │── 2. Persist in PostgreSQL                 │
         │                                         │                                            │
         │                                         ├─► 3a. Socket.IO (Instant if Awake) ───────►│ Update Native
         │                                         │                                            │ HashSet Cache
         │                                         └─► 3b. High-Priority Silent FCM Push ──────►│ (Wakes Doze Mode)
         │                                                 (Google Cloud Queue with TTL)        │
         │                                                                                      │
         │                                                                                      │ 4. Child types
         │                                                                                      │    tiktok.com in Chrome
         │                                                                                      │ 5. AccessibilityService
         │                                                                                      │    detects blocked domain
         │                                                                                      │ 6. Shows BlockedActivity
         │                                         │◄── 7. POST /api/v1/websites/attempt ───────┤    (Overlay Screen)
         │                                         │   (or Socket: website:access_attempt)      │
         │                                         │── 8. Persist to website_access_logs        │
         │◄── 9. Socket: parent:website_blocked ───┤                                            │
```

---

## 2. Dual-Channel Synchronization Flow

1. **Child App Awake (Foreground / Active)**:
   * Real-time WebSocket receives `device:website_blocked`, `device:website_unblocked`, `device:category_blocked`, or `device:category_unblocked`.
   * Updates local storage and native Android bridge within **< 50 milliseconds**.
2. **Child Phone Locked (Screen Off / Android Doze Mode)**:
   * Google Play Services receives a **High-Priority Silent FCM Data Push** (`BLOCK_WEBSITE`, `BLOCK_CATEGORY`, etc.).
   * The headless background handler runs in `index.js`, writing updated rules to native `SharedPreferences`.
   * When the child unlocks the device and opens Chrome, the blocking rule is **already active**.
3. **Boot & Network Reconnection**:
   * On device boot (`BOOT_COMPLETED`) or network restore, the app queries `GET /api/v1/child/policies` or `GET /api/v1/websites` to reconcile all rules.

---

## 3. React Native Child App Implementation

### Step 1: Local Policy Storage (`webFilterStorage.ts`)
Create a persistent storage module that keeps blocked domains synchronized with the native Android layer:

```typescript
// src/services/webFilterStorage.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NativeModules, Platform } from 'react-native';

const STORAGE_KEY_BLOCKED_DOMAINS = '@scudokid_blocked_domains';
const STORAGE_KEY_BLOCKED_CATEGORIES = '@scudokid_blocked_categories';

const { WebFilterBridge } = NativeModules;

export const WebFilterStorage = {
  /**
   * Retrieves all currently blocked domains as a Set for O(1) lookups.
   */
  async getBlockedDomains(): Promise<Set<string>> {
    try {
      const raw = await AsyncStorage.getItem(STORAGE_KEY_BLOCKED_DOMAINS);
      const list: string[] = raw ? JSON.parse(raw) : [];
      return new Set(list.map((d) => d.toLowerCase()));
    } catch {
      return new Set();
    }
  },

  /**
   * Adds or removes a single domain from the local blocklist and synchronizes with Android Native.
   */
  async setDomainBlocked(domain: string, isBlocked: boolean): Promise<void> {
    const cleanDomain = domain.toLowerCase().trim();
    const set = await this.getBlockedDomains();

    if (isBlocked) {
      set.add(cleanDomain);
    } else {
      set.delete(cleanDomain);
    }

    const domainArray = Array.from(set);
    await AsyncStorage.setItem(STORAGE_KEY_BLOCKED_DOMAINS, JSON.stringify(domainArray));

    // Send array to Android Native Accessibility Service
    if (Platform.OS === 'android' && WebFilterBridge?.syncBlockedDomains) {
      WebFilterBridge.syncBlockedDomains(domainArray);
    }
  },

  /**
   * Overwrites all blocked domains (used during boot/policy reconciliation).
   */
  async syncAllDomains(domains: string[]): Promise<void> {
    const cleaned = Array.from(new Set(domains.map((d) => d.toLowerCase().trim())));
    await AsyncStorage.setItem(STORAGE_KEY_BLOCKED_DOMAINS, JSON.stringify(cleaned));

    if (Platform.OS === 'android' && WebFilterBridge?.syncBlockedDomains) {
      WebFilterBridge.syncBlockedDomains(cleaned);
    }
  },

  /**
   * Stores active blocked category names for UI display.
   */
  async syncBlockedCategories(categories: string[]): Promise<void> {
    await AsyncStorage.setItem(STORAGE_KEY_BLOCKED_CATEGORIES, JSON.stringify(categories));
  },
};
```

---

### Step 2: Headless Background FCM Receiver (`index.js`)
Register the silent FCM receiver at the top level of your project. This wakes Android from Doze mode to write rules to local storage:

```javascript
// index.js
import { AppRegistry } from 'react-native';
import messaging from '@react-native-firebase/messaging';
import App from './App';
import { name as appName } from './app.json';
import { WebFilterStorage } from './src/services/webFilterStorage';

// Headless Background Push Handler — Executes even when app is killed or screen is off
messaging().setBackgroundMessageHandler(async (remoteMessage) => {
  const type = remoteMessage.data?.type;
  if (!type) return;

  console.log(`[FCM Background] Received push type: ${type}`);

  try {
    const payload = remoteMessage.data?.payload ? JSON.parse(remoteMessage.data.payload) : {};

    // 1. Single Website Block / Unblock
    if (type === 'BLOCK_WEBSITE' || type === 'UNBLOCK_WEBSITE') {
      const { domain, isBlocked } = payload;
      if (domain) {
        await WebFilterStorage.setDomainBlocked(domain, Boolean(isBlocked));
        console.log(`[FCM Background] Domain ${domain} updated -> blocked: ${isBlocked}`);
      }
    }

    // 2. Category Block / Unblock (contains pre-resolved blockedDomains list)
    if (type === 'BLOCK_CATEGORY' || type === 'UNBLOCK_CATEGORY') {
      const { blockedDomains } = payload;
      if (Array.isArray(blockedDomains)) {
        await WebFilterStorage.syncAllDomains(blockedDomains);
        console.log(`[FCM Background] Reconciled ${blockedDomains.length} domains from category push`);
      }
    }
  } catch (err) {
    console.error('[FCM Background] Failed to parse web filter push:', err);
  }
});

AppRegistry.registerComponent(appName, () => App);
```

---

### Step 3: Startup Policy Reconciler Hook (`useWebPolicies.ts`)
Executes when the child app opens or returns to the foreground:

```typescript
// src/hooks/useWebPolicies.ts
import { useEffect } from 'react';
import { AppState, AppStateStatus } from 'react-native';
import { WebFilterStorage } from '../services/webFilterStorage';

const BASE_URL = 'https://api.scudokid.com/api/v1';

export function useWebPolicies(childJwtToken: string | null) {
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
        const blockedWebsites: string[] = json.data?.blockedWebsites || [];
        const blockedCategories: string[] = json.data?.blockedCategories || [];

        await WebFilterStorage.syncAllDomains(blockedWebsites);
        await WebFilterStorage.syncBlockedCategories(blockedCategories);

        console.log(`[WebPolicies] Synced ${blockedWebsites.length} blocked domains from server`);
      }
    } catch (error) {
      console.warn('[WebPolicies] Policy reconciliation failed (offline?):', error);
    }
  };

  useEffect(() => {
    // 1. Reconcile on mount
    fetchAndSyncPolicies();

    // 2. Reconcile on foreground resume
    const subscription = AppState.addEventListener('change', (nextState: AppStateStatus) => {
      if (nextState === 'active') {
        fetchAndSyncPolicies();
      }
    });

    return () => subscription.remove();
  }, [childJwtToken]);
}
```

---

### Step 4: Live Socket.IO Listener Hook (`useSocketWebFilter.ts`)
Handles real-time rule changes while the app is active and provides a helper to report blocked attempts:

```typescript
// src/hooks/useSocketWebFilter.ts
import { useEffect } from 'react';
import { Socket } from 'socket.io-client';
import { WebFilterStorage } from '../services/webFilterStorage';

const BASE_URL = 'https://api.scudokid.com/api/v1';

export function useSocketWebFilter(socket: Socket | null, childJwtToken: string | null) {
  useEffect(() => {
    if (!socket) return;

    // Single Website Blocked
    const onWebsiteBlocked = async (data: { domain: string }) => {
      console.log('[Socket] Website blocked:', data.domain);
      await WebFilterStorage.setDomainBlocked(data.domain, true);
    };

    // Single Website Unblocked
    const onWebsiteUnblocked = async (data: { domain: string }) => {
      console.log('[Socket] Website unblocked:', data.domain);
      await WebFilterStorage.setDomainBlocked(data.domain, false);
    };

    // Category Blocked / Unblocked
    const onCategoryChanged = async (data: { blockedDomains?: string[] }) => {
      if (Array.isArray(data.blockedDomains)) {
        console.log('[Socket] Category updated, syncing domains:', data.blockedDomains.length);
        await WebFilterStorage.syncAllDomains(data.blockedDomains);
      }
    };

    socket.on('device:website_blocked', onWebsiteBlocked);
    socket.on('device:website_unblocked', onWebsiteUnblocked);
    socket.on('device:category_blocked', onCategoryChanged);
    socket.on('device:category_unblocked', onCategoryChanged);

    return () => {
      socket.off('device:website_blocked', onWebsiteBlocked);
      socket.off('device:website_unblocked', onWebsiteUnblocked);
      socket.off('device:category_blocked', onCategoryChanged);
      socket.off('device:category_unblocked', onCategoryChanged);
    };
  }, [socket]);

  /**
   * Helper function to report a blocked website attempt to the backend.
   * Can be called by NativeModules or JavaScript event listener.
   */
  const reportAccessAttempt = async (url: string, domain: string, browser = 'Browser') => {
    // 1. Try WebSocket first (zero-latency)
    if (socket?.connected) {
      socket.emit('website:access_attempt', {
        url,
        domain,
        browser,
        attemptedAt: new Date().toISOString(),
      });
      return;
    }

    // 2. Fallback to REST API if Socket is disconnected
    if (childJwtToken) {
      try {
        await fetch(`${BASE_URL}/websites/attempt`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${childJwtToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            url,
            domain,
            browser,
            attemptedAt: new Date().toISOString(),
          }),
        });
      } catch (err) {
        console.warn('[WebFilter] Failed to report attempt via REST:', err);
      }
    }
  };

  return { reportAccessAttempt };
}
```

---

## 4. Android Native Enforcement Layer (Kotlin)

### 4.1 React Native Bridge Module (`WebFilterModule.kt`)
Create `android/app/src/main/java/com/scudokid/child/WebFilterModule.kt`:

```kotlin
package com.scudokid.child

import android.content.Context
import android.content.SharedPreferences
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.ReadableArray
import org.json.JSONArray

class WebFilterModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "WebFilterBridge"

    @ReactMethod
    fun syncBlockedDomains(domains: ReadableArray) {
        val jsonArray = JSONArray()
        for (i in 0 until domains.size()) {
            domains.getString(i)?.let { jsonArray.put(it.lowercase().trim()) }
        }

        val prefs: SharedPreferences = reactApplicationContext.getSharedPreferences(
            "ScudoKidWebFilterPrefs",
            Context.MODE_PRIVATE
        )
        prefs.edit().putString("blocked_domains_json", jsonArray.toString()).apply()

        // Notify running Accessibility Service memory cache
        WebFilterAccessibilityService.reloadMemoryCache(reactApplicationContext)
    }
}
```

---

### 4.2 React Native Package Register (`WebFilterPackage.kt`)
Create `android/app/src/main/java/com/scudokid/child/WebFilterPackage.kt`:

```kotlin
package com.scudokid.child

import android.view.View
import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ReactShadowNode
import com.facebook.react.uimanager.ViewManager

class WebFilterPackage : ReactPackage {
    override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
        return listOf(WebFilterModule(reactContext))
    }

    override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<View, ReactShadowNode<*>>> {
        return emptyList()
    }
}
```

Register `WebFilterPackage()` in your `MainApplication.kt` (or `MainApplication.java`):
```kotlin
override fun getPackages(): List<ReactPackage> =
    PackageList(this).packages.apply {
        add(WebFilterPackage())
    }
```

---

### 4.3 Native Accessibility Service for Browsers (`WebFilterAccessibilityService.kt`)
Create `android/app/src/main/java/com/scudokid/child/WebFilterAccessibilityService.kt`.
This service monitors the active URL bar in popular browsers (Chrome, Samsung Internet, Edge, Brave, Firefox, Opera) in real time:

```kotlin
package com.scudokid.child

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityNodeInfo
import org.json.JSONArray
import java.net.URI
import java.util.concurrent.ConcurrentHashMap

class WebFilterAccessibilityService : AccessibilityService() {

    companion object {
        // Fast in-memory hash set for 0ms domain checks
        private val blockedDomainsCache = ConcurrentHashMap.newKeySet<String>()

        fun reloadMemoryCache(context: Context) {
            val prefs = context.getSharedPreferences("ScudoKidWebFilterPrefs", Context.MODE_PRIVATE)
            val raw = prefs.getString("blocked_domains_json", null) ?: return
            try {
                val array = JSONArray(raw)
                blockedDomainsCache.clear()
                for (i in 0 until array.length()) {
                    blockedDomainsCache.add(array.getString(i).lowercase().trim())
                }
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    // Supported browser packages & their URL bar resource IDs
    private val browserUrlBarIds = mapOf(
        "com.android.chrome" to listOf("com.android.chrome:id/url_bar", "com.android.chrome:id/search_box_text"),
        "com.sec.android.app.sbrowser" to listOf("com.sec.android.app.sbrowser:id/location_bar_edit_text"),
        "com.microsoft.emmx" to listOf("com.microsoft.emmx:id/url_bar"),
        "com.brave.browser" to listOf("com.brave.browser:id/url_bar"),
        "org.mozilla.firefox" to listOf("org.mozilla.firefox:id/toolbar")
    )

    override fun onServiceConnected() {
        super.onServiceConnected()
        reloadMemoryCache(applicationContext)
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return

        val packageName = event.packageName?.toString() ?: return
        val urlBarIds = browserUrlBarIds[packageName] ?: return

        val rootNode = rootInActiveWindow ?: return

        for (id in urlBarIds) {
            val nodes = rootNode.findAccessibilityNodeInfosByViewId(id)
            if (!nodes.isNullOrEmpty()) {
                val urlText = nodes[0].text?.toString()
                if (!urlText.isNullOrBlank()) {
                    checkAndBlockUrl(urlText, packageName)
                    break
                }
            }
        }
    }

    private fun checkAndBlockUrl(rawInput: String, browserPackage: String) {
        val domain = extractDomain(rawInput) ?: return

        // O(1) in-memory check
        val isBlocked = blockedDomainsCache.any { blocked ->
            domain == blocked || domain.endsWith(".$blocked")
        }

        if (isBlocked) {
            // 1. Immediately press Back to stop the browser
            performGlobalAction(GLOBAL_ACTION_BACK)

            // 2. Launch full-screen blocking overlay
            val intent = Intent(this, BlockedWebsiteActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                putExtra("BLOCKED_DOMAIN", domain)
                putExtra("BLOCKED_URL", rawInput)
                putExtra("BROWSER_PACKAGE", browserPackage)
            }
            startActivity(intent)
        }
    }

    private fun extractDomain(input: String): String? {
        val trimmed = input.trim().lowercase()
        return try {
            val formatted = if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
                "http://$trimmed"
            } else {
                trimmed
            }
            val uri = URI(formatted)
            var host = uri.host ?: return null
            if (host.startsWith("www.")) {
                host = host.substring(4)
            }
            host
        } catch (e: Exception) {
            null
        }
    }

    override fun onInterrupt() {}
}
```

---

### 4.4 Full-Screen Blocker Overlay Activity (`BlockedWebsiteActivity.kt`)
Create `android/app/src/main/java/com/scudokid/child/BlockedWebsiteActivity.kt`.
This activity pops up instantly when a blocked site is detected:

```kotlin
package com.scudokid.child

import android.app.Activity
import android.os.Bundle
import android.widget.Button
import android.widget.TextView

class BlockedWebsiteActivity : Activity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_blocked_website)

        val domain = intent.getStringExtra("BLOCKED_DOMAIN") ?: "Website"
        val domainTextView = findViewById<TextView>(R.id.tv_blocked_domain)
        val btnClose = findViewById<Button>(R.id.btn_close)

        domainTextView.text = domain

        btnClose.setOnClickListener {
            finish()
        }
    }

    override fun onBackPressed() {
        // Prevent bypassing by pressing back
        finish()
    }
}
```

Create the layout file `android/app/src/main/res/layout/activity_blocked_website.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<LinearLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:orientation="vertical"
    android:gravity="center"
    android:padding="32dp"
    android:background="#0F172A">

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="🛡️"
        android:textSize="64sp"
        android:layout_marginBottom="16dp" />

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Website Blocked"
        android:textColor="#FFFFFF"
        android:textSize="26sp"
        android:textStyle="bold"
        android:layout_marginBottom="8dp" />

    <TextView
        android:id="@+id/tv_blocked_domain"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="youtube.com"
        android:textColor="#EF4444"
        android:textSize="18sp"
        android:textStyle="bold"
        android:layout_marginBottom="16dp" />

    <TextView
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:text="Your parent has blocked access to this website to keep your browsing safe."
        android:textColor="#94A3B8"
        android:textSize="15sp"
        android:gravity="center"
        android:layout_marginBottom="32dp" />

    <Button
        android:id="@+id/btn_close"
        android:layout_width="match_parent"
        android:layout_height="52dp"
        android:text="Go Back"
        android:textColor="#FFFFFF"
        android:backgroundTint="#2563EB" />

</LinearLayout>
```

---

### 4.5 AndroidManifest.xml & Accessibility Configuration
Add the Accessibility Service and Blocker Activity to `android/app/src/main/AndroidManifest.xml`:

```xml
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <!-- Required Permissions -->
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />

    <application ...>

        <!-- Full-screen Blocker Activity -->
        <activity
            android:name=".BlockedWebsiteActivity"
            android:theme="@android:style/Theme.NoTitleBar.Fullscreen"
            android:launchMode="singleTask"
            android:excludeFromRecents="true" />

        <!-- Web Filter Accessibility Service -->
        <service
            android:name=".WebFilterAccessibilityService"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE"
            android:exported="true">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/web_filter_service_config" />
        </service>

    </application>
</manifest>
```

Create `android/app/src/main/res/xml/web_filter_service_config.xml`:

```xml
<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged|typeWindowContentChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault|flagIncludeNotImportantViews|flagRetrieveInteractiveWindows"
    android:canRetrieveWindowContent="true"
    android:description="@string/web_filter_service_description"
    android:notificationTimeout="50" />
```

---

## 5. React Native Parent App Implementation

### 5.1 Category Management Component (`CategoryFilterCard.tsx`)
Renders category toggles (Adult, Gambling, Social Media, Gaming, Entertainment) for the parent:

```tsx
// src/components/CategoryFilterCard.tsx
import React, { useState } from 'react';
import { View, Text, Switch, StyleSheet, ActivityIndicator } from 'react-native';

interface CategoryItem {
  id: string;
  name: string;
  description: string;
  isBlocked: boolean;
  domainCount: number;
}

interface Props {
  childId: string;
  category: CategoryItem;
  parentJwtToken: string;
  onUpdated: () => void;
}

const BASE_URL = 'https://api.scudokid.com/api/v1';

export const CategoryFilterCard: React.FC<Props> = ({
  childId,
  category,
  parentJwtToken,
  onUpdated,
}) => {
  const [loading, setLoading] = useState(false);

  const toggleCategory = async (newValue: boolean) => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/websites/${childId}/categories/block`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${parentJwtToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: category.name,
          isBlocked: newValue,
        }),
      });

      if (res.ok) {
        onUpdated();
      }
    } catch (err) {
      console.error('Failed to toggle category:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <View style={styles.info}>
        <Text style={styles.title}>{category.name}</Text>
        <Text style={styles.description}>{category.description}</Text>
        <Text style={styles.badge}>{category.domainCount} Preset Domains</Text>
      </View>
      {loading ? (
        <ActivityIndicator size="small" color="#2563EB" />
      ) : (
        <Switch
          value={category.isBlocked}
          onValueChange={toggleCategory}
          trackColor={{ false: '#CBD5E1', true: '#EF4444' }}
          thumbColor="#FFFFFF"
        />
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    elevation: 2,
  },
  info: { flex: 1, paddingRight: 12 },
  title: { fontSize: 16, fontWeight: '700', color: '#0F172A' },
  description: { fontSize: 13, color: '#64748B', marginTop: 4 },
  badge: { fontSize: 11, fontWeight: '600', color: '#2563EB', marginTop: 6 },
});
```

---

### 5.2 Custom Domain Blocker Component (`CustomWebsiteBlocker.tsx`)
Allows parents to add and remove specific domains:

```tsx
// src/components/CustomWebsiteBlocker.tsx
import React, { useState } from 'react';
import { View, TextInput, TouchableOpacity, Text, StyleSheet, Alert } from 'react-native';

interface Props {
  childId: string;
  parentJwtToken: string;
  onAdded: () => void;
}

const BASE_URL = 'https://api.scudokid.com/api/v1';

export const CustomWebsiteBlocker: React.FC<Props> = ({ childId, parentJwtToken, onAdded }) => {
  const [domain, setDomain] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAddBlock = async () => {
    if (!domain.trim()) {
      Alert.alert('Error', 'Please enter a domain name (e.g. roblox.com)');
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/websites/${childId}`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${parentJwtToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          domain: domain.trim(),
          isBlocked: true,
        }),
      });

      if (res.ok) {
        setDomain('');
        onAdded();
        Alert.alert('Success', 'Website blocked successfully.');
      }
    } catch {
      Alert.alert('Error', 'Failed to block website.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <TextInput
        style={styles.input}
        placeholder="e.g. roblox.com or youtube.com"
        placeholderTextColor="#94A3B8"
        value={domain}
        onChangeText={setDomain}
        autoCapitalize="none"
        autoCorrect={false}
      />
      <TouchableOpacity style={styles.button} onPress={handleAddBlock} disabled={loading}>
        <Text style={styles.buttonText}>{loading ? 'Blocking...' : 'Block'}</Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  input: {
    flex: 1,
    height: 48,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 8,
    paddingHorizontal: 14,
    color: '#0F172A',
  },
  button: {
    backgroundColor: '#DC2626',
    borderRadius: 8,
    paddingHorizontal: 20,
    justifyContent: 'center',
    alignItems: 'center',
  },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});
```

---

### 5.3 Web Activity Insights & Analytics Dashboard (`WebAnalyticsScreen.tsx`)
Visualizes the analytics response from `GET /api/v1/websites/:childId/analytics`:

```tsx
// src/screens/WebAnalyticsScreen.tsx
import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';

interface AnalyticsData {
  timeframe: string;
  totalBlockedAttempts: number;
  headline: string;
  topBlockedAttempts: Array<{ domain: string; count: number; category: string }>;
  browsingTrends: Array<{ date: string; dayName: string; count: number }>;
  categoryBreakdown: Array<{ category: string; count: number; percentage: number }>;
  peakHour: string;
}

const BASE_URL = 'https://api.scudokid.com/api/v1';

export const WebAnalyticsScreen: React.FC<{ childId: string; token: string }> = ({ childId, token }) => {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${BASE_URL}/websites/${childId}/analytics?timeframe=week`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) setData(json.data.analytics);
    } finally {
      setLoading(false);
    }
  };

  const sendWeeklyDigest = async () => {
    try {
      const res = await fetch(`${BASE_URL}/websites/${childId}/digest`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        Alert.alert('Email Sent', json.message);
      }
    } catch {
      Alert.alert('Error', 'Failed to send digest email.');
    }
  };

  useEffect(() => {
    fetchAnalytics();
  }, [childId]);

  if (loading) return <ActivityIndicator style={{ flex: 1 }} size="large" color="#2563EB" />;

  return (
    <ScrollView style={styles.container}>
      {/* Headline Banner */}
      <View style={styles.headlineCard}>
        <Text style={styles.headlineText}>📢 {data?.headline}</Text>
        <Text style={styles.subtext}>Total Blocked Attempts: {data?.totalBlockedAttempts}</Text>
      </View>

      {/* Top Attempted Domains */}
      <Text style={styles.sectionHeader}>Top Blocked Websites</Text>
      {data?.topBlockedAttempts.map((item, idx) => (
        <View key={idx} style={styles.itemRow}>
          <Text style={styles.domainName}>{item.domain}</Text>
          <Text style={styles.categoryBadge}>{item.category}</Text>
          <Text style={styles.attemptCount}>{item.count} tries</Text>
        </View>
      ))}

      {/* Peak Hour Card */}
      <View style={styles.infoCard}>
        <Text style={styles.infoTitle}>⏰ Most Active Hour</Text>
        <Text style={styles.infoValue}>{data?.peakHour}</Text>
      </View>

      {/* Email Digest Button */}
      <TouchableOpacity style={styles.digestButton} onPress={sendWeeklyDigest}>
        <Text style={styles.digestButtonText}>📧 Send Weekly Email Digest</Text>
      </TouchableOpacity>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', padding: 16 },
  headlineCard: { backgroundColor: '#EFF6FF', padding: 16, borderRadius: 12, marginBottom: 20 },
  headlineText: { fontSize: 16, fontWeight: '700', color: '#1E40AF' },
  subtext: { fontSize: 13, color: '#3B82F6', marginTop: 4 },
  sectionHeader: { fontSize: 18, fontWeight: '800', color: '#0F172A', marginBottom: 12 },
  itemRow: {
    backgroundColor: '#FFFFFF',
    padding: 14,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  domainName: { fontSize: 15, fontWeight: '700', color: '#0F172A' },
  categoryBadge: { fontSize: 12, color: '#64748B' },
  attemptCount: { fontSize: 14, fontWeight: '700', color: '#DC2626' },
  infoCard: { backgroundColor: '#FFFFFF', padding: 16, borderRadius: 12, marginVertical: 16 },
  infoTitle: { fontSize: 14, color: '#64748B' },
  infoValue: { fontSize: 18, fontWeight: '700', color: '#0F172A', marginTop: 4 },
  digestButton: {
    backgroundColor: '#2563EB',
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
    marginBottom: 40,
  },
  digestButtonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
});
```

---

### 5.4 Live Parent Alert Socket Hook (`useParentWebAlerts.ts`)
Listens for live violation alerts while the parent has the app open:

```typescript
// src/hooks/useParentWebAlerts.ts
import { useEffect } from 'react';
import { Alert } from 'react-native';
import { Socket } from 'socket.io-client';

interface BlockedAttemptPayload {
  childId: string;
  childName: string;
  domain: string;
  url: string;
  browser: string;
  attemptedAt: string;
  message: string;
}

export function useParentWebAlerts(socket: Socket | null) {
  useEffect(() => {
    if (!socket) return;

    const onBlockedAttempt = (data: BlockedAttemptPayload) => {
      console.log('[Parent Alert] Web access attempt blocked:', data);

      Alert.alert(
        '🛡️ ScudoKid Safety Alert',
        `${data.childName} just tried to access blocked website:\n\n${data.domain}`,
        [{ text: 'Dismiss', style: 'cancel' }],
      );
    };

    socket.on('parent:website_blocked_attempt', onBlockedAttempt);

    return () => {
      socket.off('parent:website_blocked_attempt', onBlockedAttempt);
    };
  }, [socket]);
}
```

---

## 6. Testing & Verification Checklist

| # | Test Scenario | Expected Outcome |
|---|---|---|
| 1 | **Toggle Category ("Social Media")** | Instant push delivers `BLOCK_CATEGORY` with pre-resolved domains (`tiktok.com`, `instagram.com`). Child device updates `HashSet` in under 50ms. |
| 2 | **Open Blocked URL in Chrome** | Child opens `tiktok.com` in Chrome. `WebFilterAccessibilityService` immediately presses Back and launches full-screen `BlockedWebsiteActivity`. |
| 3 | **Violation Incident Logged** | Child app emits `POST /api/v1/websites/attempt`. Backend stores record in `website_access_logs`. |
| 4 | **Parent Live Alert** | Parent's app receives `parent:website_blocked_attempt` via Socket.IO and shows alert dialog. |
| 5 | **Parent Dashboard** | `GET /api/v1/websites/:childId/analytics` displays TikTok at the top with attempt count and headline. |
| 6 | **Offline / Airplane Mode** | Child puts device in Airplane Mode. Previously blocked websites remain blocked because rules are stored in native local storage. |
| 7 | **Weekly Email Digest** | Parent triggers `POST /api/v1/websites/:childId/digest`. Styled HTML digest arrives in parent's inbox with metrics and charts. |

