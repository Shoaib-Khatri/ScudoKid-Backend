# Device Telemetry — Integration Guide (Child App + Parent Portal)

Current-status device telemetry (battery, network, GPS, screen state, etc.) for a paired
child device. This extends the existing `device_profiles` table/endpoints — it is **not**
a historical log. Every report overwrites the one row that already exists for that child;
nothing is retained beyond the latest value. There is no separate "telemetry" table, no
new REST route, and no new permissions model — this plugs into the device-profile
pipeline that was already shipped.

If you're looking for app-inventory (installed apps) or permission-snapshot reporting,
those are separate, already-documented features (`/apps/*`, `/device/permissions`) — not
covered here.

---

## 1. How current-status data gets from the child device to the parent

```
Child app                         Backend                          Parent portal
   |-- socket: device:telemetry ----->|                                  |
   |         (frequent, live)         |-- upserts device_profiles row    |
   |                                  |-- emits device:profile_updated ->|  (throttled)
   |                                  |                                  |
   |-- REST: POST /device/profile --->|   (same upsert, same throttling) |
   |      (startup / full sync /     |                                  |
   |       socket unavailable)        |                                  |
```

Two ingestion channels, **same backend logic either way** — pick whichever fits the
situation:

- **Socket (`device:telemetry` event) — use this for frequent pings.** The child device
  already holds a persistent authenticated socket connection (set up at pairing
  confirmation). Sending telemetry over it avoids a full HTTP request per sample.
- **REST (`POST /device/profile`) — use this for the initial full profile upload, or
  whenever the socket isn't currently connected.** Identical payload shape, identical
  server-side behavior.

Both channels funnel into the exact same upsert + throttle + delta-emit logic
(`DeviceService.uploadDeviceProfile`). There is nothing the client does differently
between them except which transport sends the payload.

---

## 2. What the server does with every report (both channels)

1. **Write throttle** — if this child already wrote within the last **10 seconds**
   (`DEVICE_TELEMETRY_MIN_INTERVAL_MS`), the new report is acknowledged but **not**
   persisted. This protects the database from excessive update churn if the child app
   reports faster than necessary. There's no benefit to the client sending faster than
   this floor — anything faster is simply dropped server-side.
2. **Upsert** — otherwise, the report is merged into the child's single `device_profiles`
   row. Only the fields you send are updated; omitted fields keep their previous value.
   `permissions` is deep-merged key-by-key; everything else is a plain overwrite.
3. **Delta-or-heartbeat emit to the parent** — the parent is pushed a live
   `device:profile_updated` socket event only when `batteryLevel`, `isCharging`,
   `screenOn`, or `networkType` actually changed since the last push, **or** 60 seconds
   (`DEVICE_TELEMETRY_EMIT_INTERVAL_MS`) have passed with no push at all (a heartbeat
   ceiling). Every accepted write still updates the database regardless of whether this
   emit fires — the throttling only affects the real-time push to the parent's screen,
   not what's stored.

You do not need to implement any of this logic on the client — just send reports as
often as makes sense (recommended: every 15–30s, or immediately on a meaningful OS event
like charging-state-changed), and the server handles the rest.

---

## 3. Child app integration

### Auth

Use the long-lived child device JWT issued at pairing confirmation (`purpose:
"child_device_session"`). Same token used for every other child-side endpoint
(`/device/profile`, `/device/permissions`, `/apps/*`).

- **REST:** `Authorization: Bearer <childToken>` header.
- **Socket:** pass the token as `auth: { token }` when connecting (also accepted via
  `query.token` or an `Authorization` header, in that priority order).

### Payload shape (send only the fields you have — all optional)

| Field | Type | Notes |
|---|---|---|
| `batteryLevel` | integer 0–100 | |
| `isCharging` | boolean | |
| `powerSource` | string | e.g. `battery`, `ac`, `usb`, `wireless` |
| `screenOn` | boolean | |
| `availableRam` | integer (bytes) | currently free RAM |
| `totalRam` | integer (bytes) | static, send once / rarely |
| `freeStorage` | integer (bytes) | |
| `totalStorage` | integer (bytes) | static, send once / rarely |
| `networkType` | string | e.g. `wifi`, `cellular`, `none` |
| `networkStrength` | integer | signal strength in dBm, e.g. `-65` |
| `wifiSsid` | string (max 64) | |
| `isVpnActive` | boolean | |
| `isGpsEnabled` | boolean | |
| `latitude` | number, -90..90 | requires location permission granted |
| `longitude` | number, -180..180 | |
| `accuracy` | number ≥ 0 | GPS accuracy radius in meters |
| `rawPayload` | object | optional escape hatch for fields not in this table yet |
| `isRooted`, `isEmulator`, `isVpnActive`, `adbEnabled`, `lockScreenEnabled`, `airplaneModeOn` | boolean | device integrity/security signals |
| `os`, `osVersion`, `sdkVersion`, `manufacturer`, `model`, `timezone`, `language`, `carrier`, `simState`, `purpose` | string | static device identity — send on first report, rarely after |

Don't send GPS fields if location permission hasn't been granted — check
`GET /device/permissions` or the `monitoring.location` field from
`GET /device/profile` to know whether it's worth collecting.

### Socket — primary path for frequent pings

```js
import { io } from "socket.io-client";

const socket = io("https://<your-api-host>", {
  auth: { token: childDeviceJwt },
  transports: ["websocket"],
});

function reportTelemetry(payload) {
  socket.emit("device:telemetry", payload, (ack) => {
    if (!ack.success) {
      console.warn("Telemetry rejected:", ack.error);
    }
    // ack.data.message tells you whether it was stored or throttled —
    // both are a normal, expected outcome, not an error.
  });
}

// Example: every 20s
setInterval(() => {
  reportTelemetry({
    batteryLevel: getBatteryLevel(),
    isCharging: isCharging(),
    screenOn: isScreenOn(),
    networkType: getNetworkType(),
    networkStrength: getSignalStrength(),
    latitude: lastKnownLocation?.lat,
    longitude: lastKnownLocation?.lng,
    accuracy: lastKnownLocation?.accuracy,
  });
}, 20_000);

// Also fire immediately on meaningful OS events, not just the interval:
onChargingStateChanged((charging) => reportTelemetry({ isCharging: charging }));
onScreenStateChanged((on) => reportTelemetry({ screenOn: on }));
```

### REST — full profile sync / fallback when socket is unavailable

```
POST /api/v1/device/profile
Authorization: Bearer <childDeviceJwt>
Content-Type: application/json

{
  "os": "Android",
  "osVersion": "14",
  "manufacturer": "Samsung",
  "model": "SM-G991B",
  "totalRam": 8589934592,
  "batteryLevel": 72,
  "isCharging": false,
  "networkType": "wifi"
}
```
Use this once at app startup (full device identity + first status), and again any time
the socket connection has been down for a while and you've batched up the latest status
locally.

### Reading your own last-reported state (rarely needed, mostly for debugging)

`GET /api/v1/device/profile` with the child JWT returns the full stored profile exactly
as the parent would see it.

---

## 4. Parent portal integration

### Auth

Normal parent JWT (`Authorization: Bearer <parentToken>`), same as every other
parent-facing endpoint.

### Reading current status (on page load / screen open)

```
GET /api/v1/device/:childId/profile
Authorization: Bearer <parentToken>
```

Response:
```json
{
  "meta": { "status": 200, "message": "success" },
  "data": {
    "childId": "...",
    "profile": {
      "batteryLevel": 72, "isCharging": false, "powerSource": "battery",
      "screenOn": true, "networkType": "wifi", "networkStrength": -55,
      "latitude": 24.8607, "longitude": 67.0011, "accuracy": 8.5,
      "lastCapturedAt": "2026-10-02T10:50:42.330Z",
      "...": "...all other fields, whatever was last reported"
    },
    "monitoring": {
      "location": { "available": true, "status": "available" },
      "screenTime": { "available": true, "status": "degraded", "reason": "..." },
      "appInventory": { "...": "..." },
      "sos": { "...": "..." }
    },
    "stale": false,
    "lastCapturedAt": "2026-10-02T10:50:42.330Z"
  }
}
```

- `stale: true` means the device hasn't reported in over 24h (`DEVICE_PROFILE_STALE_AFTER_MS`)
  — show this as "last seen X ago, may be out of date" rather than trusting the numbers
  as live.
- `monitoring` is derived from granted *permissions*, not from telemetry freshness — a
  capability can show `available` even if no recent sample has arrived yet. Use `stale`
  for the "is this actually live" signal, `monitoring` for "did the user grant what's
  needed."
- Fields the child has never reported come back as `null` — handle that in the UI
  (e.g., "Not reported yet" instead of blank/zero).

### Live updates (while a parent has a screen open)

```js
import { io } from "socket.io-client";

const socket = io("https://<your-api-host>", {
  auth: { token: parentJwt },
  transports: ["websocket"],
});

socket.on("device:profile_updated", ({ childId, lastCapturedAt }) => {
  if (childId === currentlyViewedChildId) {
    // Re-fetch GET /device/:childId/profile, or maintain local state and
    // merge — the event payload itself is intentionally minimal
    // (just childId + lastCapturedAt), not the full profile.
    refetchDeviceProfile(childId);
  }
});

socket.on("device:permissions_updated", ({ childId, permissions, monitoring }) => {
  // Fired separately when the child updates its permission grants.
});
```

**Important:** this event does not fire on every single telemetry sample — see §2. Don't
build UI that expects a push every N seconds; build UI that reacts whenever the event
arrives and otherwise trusts the last-fetched snapshot plus `stale`.

### Optional: `device:join` room (not required for the above to work)

A `device:<childId>` room exists for future two-way/device-specific features. Parents may
join it via:
```js
socket.emit("device:join", { childId }, (ack) => {
  // ack.success === false if this child doesn't belong to you
});
```
`device:profile_updated` is pushed directly to the parent's own session (`emitToUser`),
**not** through this room — joining it is optional and not required to receive the
updates described above.

---

## 5. Notes for both teams

- **No history, by design.** If product later wants a battery/location trend graph, that
  needs a separate decision (a real history table + retention policy) — don't build
  client-side assumptions around "the server remembers past samples," because it
  currently doesn't.
- **GPS is sensitive.** Only the verified parent of a child ever receives that child's
  coordinates (`emitToUser`, never broadcast to a room). The pre-existing `device:join`
  gap that would have let any parent join any child's room by guessing an ID has been
  fixed as part of this change — it now checks real ownership.
- **Plausibility bounds are enforced server-side**: `latitude` -90..90, `longitude`
  -180..180, `batteryLevel` 0–100, `networkStrength` -150..0. Out-of-range values are
  rejected with a 400, not silently clamped.
