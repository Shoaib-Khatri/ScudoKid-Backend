# ScudoKid Backend — Device Telemetry & Parental Monitoring Plan

Design for collecting data from the paired child device and serving it to the parent portal.

Confirmed decisions:
- **Platform:** Android-first (full depth); iOS only what its APIs allow (location, limited app metadata).
- **Sync model:** Parent/web pull only — no scheduled pushes. Pull is delivered via an FCM data-message wake-up + child upload.
- **MVP depth:** device profile, app inventory, location history, activity/SOS events, per-app screen-time, and SMS/calls/browser history *where the OS/policy permits*.

Grounding in the existing codebase:
- Child device receives a `365d` JWT with `{ id: childId, childId, parentId, name, role: "child", purpose: "child_device_session" }` at pairing (`pairing.service.ts`).
- The child JWT cannot pass the existing `resolveAuthenticatedUser` (it does `User.findByPk(childId)` on a `children` row) → a dedicated `childAuthMiddleware` is required.
- Parent requests already use the ownership pattern `findChildForParentOrThrow(parentId, childId)`.
- Response envelope (`meta`/`data`) and global Joi `routeValidators` apply to all new endpoints.

---

## 1. Architecture: parent-pull via FCM request/response

A web server cannot open an inbound connection to a phone. "Pull" therefore means:

```
Parent clicks "Sync device"
   └─ POST /child/:childId/sync            (server logs a DataRequest, short TTL)
        └─ FCM *data* message to child app  (uses fcmToken captured at pairing confirm)
             └─ child collects the requested category
                  └─ child POSTs result to child-side endpoint
                       └─ server stores it; parent GET now returns fresh data
```

Two API surfaces, both under the existing `meta`/`data` envelope:

| Side | Endpoints | Auth |
|---|---|---|
| Parent/web (reads + trigger) | `GET` profile, apps, usage, location, activity, sms, calls, browser; `POST /child/:childId/sync`; `GET /child/:childId/sync/status` | parent `authMiddleware` + `findChildForParentOrThrow` |
| Child device (uploads) | `POST /child/device/profile`, `/child/device/apps`, `/child/device/usage`, `/child/location`, `/child/events`, `/child/sms`, `/child/calls`, `/child/browser` | `childAuthMiddleware` (JWT `child_device_session` + `isLinked` check) |

Each child upload carries a `x-data-request-id` header (and `device_version`) tying it back to the parent request that triggered it, so the server can mark a `DataRequest` `pending → partial → completed`.

Optional: long-lived Socket.IO room `child:<childId>` for real-time control; FCM is the reliable channel in foreground **and** background.

---

## 2. Data model (new Sequelize models + interfaces)

Static metadata may stay on `children.deviceInfo`; all telemetry gets dedicated tables keyed by `childId` + `capturedAt`.

### `device_profiles` (one row, upsert)
os, osVersion, sdkVersion, buildId, manufacturer, model, **hashed** deviceId, totalRam, totalStorage, freeStorage, screenResolution, batteryLevel/%, isCharging, isRooted, isEmulator, lockScreenEnabled, adbEnabled, timezone, language, carrier, uptime, lastBootTime, lastCapturedAt.

### `device_applications` (snapshot, server diffs)
packageName, appName, versionName, versionCode, sizeBytes, isSystemApp, installedAt, updatedAt, lastUsedAt, isEnabled, lastSeenAt.

### `device_usage_daily` (Android `UsageStatsManager`)
childId, date, packageName, foregroundSeconds, backgroundSeconds, launchCount, source (`usage_stats`), updatedAt.

### `child_locations`
childId, latitude, longitude, accuracyMeters, altitude, speedMps, bearing, provider (`gps`/`network`/`fused`), isGeofenceBoundary, recordedAt (device clock), capturedAt.

### `telemetry_events`
type: `sos | screen_on | screen_off | app_launched | geofence_enter | geofence_exit | low_battery | charge_start | charge_stop | device_boot | network_switch`, occurredAt, payload JSONB.

### `sms_logs` / `call_logs` / `browser_history`
Shared shape: childId, direction (`incoming/outgoing`), remoteHash, body/preview (SMS), duration (calls), url/domain/title (browser), rawForbidden, source, captureStatus (`available | restricted`), occurredAt.

### Supporting tables
- `data_requests`: id, childId, parentId, category, status (`pending|partial|completed|failed|expired`), createdAt, completedAt, expiresAt.

### PII / retention (treat all telemetry as PII)
- Hash device identifiers (no raw MAC/IMEI/phone numbers).
- Retention: location, SMS, calls, browser, events → 30–90 day window; aggregated daily usage can persist longer.
- Schema stores `source` + `captureStatus` so the API stays uniform even when the OS blocks capture.

---

## 3. Platform feasibility (design against it)

| Data | Android | iOS | How |
|---|---|---|---|
| Device profile | Most fields | Subset | `Build` / `PackageManager`; iOS `UIDevice` only |
| App inventory | `QUERY_ALL_PACKAGES` (Play approval) | Not available | PackageManager |
| Per-app usage | `PACKAGE_USAGE_STATS` special access | Not available | UsageStatsManager |
| Location | Fine + background permission (Play policy) | Significant-location / Always | GPS / fused |
| Activity/SOS events | Yes (foreground + events) | Limited background | Battery/Activity APIs |
| SMS | Only default SMS handler or Device Owner | None | — |
| Call logs | Only default dialer or Device Owner; Accessibility sees state only | None | — |
| Browser history | Not readable from Chrome; only own embedded WebView or VPN | None | — |

Implication: **SMS/calls/browser require a product decision** — ScudoKid would need to run as the default SMS handler / Device Owner, and ship its own embedded WebView "browser" (which also enables coherent per-app time + content filtering). The API is designed to hold this data, but devices that cannot capture it report `captureStatus: "restricted"` and store nothing.

---

## 4. Build order

1. `childAuthMiddleware` + `Express.Request.child` type + child-side route registry + Joi schemas.
2. `device_profiles`, `child_locations`, `telemetry_events` models; parent GETs + child POSTs (true MVP).
3. FCM data-message request/response job: `data_requests` table, fire-and-forget message, status polling.
4. `device_applications` snapshot + parent apps view (server-side diff).
5. `device_usage_daily` (Android special access).
6. SMS/calls/browser tables with `source`/`captureStatus`, populated only where the OS/policy allows.
7. Alerts to parent portal via existing `emitToUser(parentId, ...)` + FCM push (SOS, geofence exit, low battery).

---

## 5. Checklist before implementation

- [x] `childAuthMiddleware` verifying `child_device_session` + `isLinked`, and `Express.Request.child` augmentation.
- [ ] Fire and forget vs acknowledged FCM delivery semantics (data message, channel priority).
- [ ] `data_requests` expiry (parent pull should time out, not hang).
- [ ] Ownership enforcement on every parent read endpoint (`findChildForParentOrThrow`).
- [ ] `x-data-request-id` required on child uploads; unknown request ids rejected.
- [ ] Retention/cleanup job for location/events/sms/calls/browser.
- [ ] Play Family Policy / Designed-for-Families transparency + consent surface before launching child data collection.

Progress (2026-09):
- **Done:** `childAuthMiddleware`, `req.child` typing, child-side route registry + Joi schemas, and the `device_profiles` model (one row per child, upsert) with a **JSONB `permissions` snapshot** (merged partial uploads) + `lastCapturedAt`. Child `POST /child/device/profile`; parent `GET /child/:childId/profile` returns stored profile, permissions, a derived per-capability monitoring report (`available/degraded/unavailable`), and a `stale` flag. <br>**Not yet done:** `child_locations` / `telemetry_events` models and the rest of the telemetry endpoints (item 2) — those land in the next tranche.

Progress (2026-10) — **deviation from §2's original data model, confirmed deliberately:**
- Current-status fields (battery/network/GPS/screen-on/etc — see `TELEMETRY_INTEGRATION_GUIDE.md`) were added **directly onto `device_profiles`** (still one row per child, upsert-only) rather than into the `child_locations` / `telemetry_events` history tables this doc originally envisioned. Product explicitly wants "current status of the fields," not a retained log — so there is currently **no location/event history, and no retention job**, by design. If a historical trend view (battery over time, location history) becomes a real requirement, that's new scope: a genuine history table + retention policy, not a reuse of this current-status row.
- Also added: a live `device:telemetry` socket event (child → server, same upsert as the REST endpoint) alongside the existing `POST /device/profile`, a 10s per-child write-throttle and delta/60s-heartbeat emit throttle to the parent (so high-frequency pings don't flood either the DB or the parent's socket), and a fix to a pre-existing gap where `device:join` let any parent join any child's room with no ownership check — now verified against `parentId` before joining.
- **Found but not fixed (separate, pre-existing, out of scope for this change):** `sequelize.sync({ alter: true })` silently fails for this schema (Sequelize generates invalid SQL — `SET DEFAULT ... REFERENCES ...` — when altering `users.roleId`, which has both a default and an FK) and falls back to a no-op sync. In practice this means **no table has been alter-synced automatically for a while**; schema changes (including this tranche's) were applied via direct SQL. Worth a real fix before relying on `alter: true` again.