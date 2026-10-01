# ScudoKid — Pairing & Telemetry WebSockets Specification

This document defines the real-time **Socket.IO protocol**, **event catalog**, and **connection contracts** for device pairing and telemetry synchronization between the **ScudoKid Backend**, the **Parent Web Portal**, and the **Child Mobile App**.

> **Note**: This document focuses strictly on the WebSocket network protocol, event schemas, and client listener/emitter contracts. It intentionally excludes frontend UI/JSX components.

---

## 1. Architectural Overview

```
   ┌────────────────────────────────────────────────────────┐
   │                  ScudoKid Backend                      │
   │               (Shared HTTP & WS Port)                  │
   └───────────────────────────┬────────────────────────────┘
                               │
               ┌───────────────┴───────────────┐
               ▼                               ▼
     Room: "user:<parentId>"          Room: "user:<childId>"
               ▲                               ▲
               │ (Listens for pairing)         │ (Emits telemetry post-pairing)
   ┌───────────┴──────────┐        ┌───────────┴──────────┐
   │  Parent Web Portal   │        │   Child Mobile App   │
   │  (Authenticated JWT) │        │  (Authenticated JWT) │
   └──────────────────────┘        └──────────────────────┘
```

### Core Design Principles
1. **Single Port Architecture**: Socket.IO runs on the exact same HTTP server port as the Express REST API (`http://localhost:5000` / `https://api.scudokid.com`).
2. **Unified Authentication**: Sockets authenticate using the exact same JWT access tokens issued by the REST authentication endpoints. No separate WebSocket credentials exist.
3. **Room-Per-User Isolation**: Every successfully authenticated socket automatically joins a private room named:
   ```
   user:<userId>
   ```
   - Parents connect with their Parent JWT $\rightarrow$ automatically join `user:<parentId>`.
   - Paired children connect with their Child JWT $\rightarrow$ automatically join `user:<childId>`.
4. **Authoritative Backend Emission**: During device pairing, the child device does not need an active socket connection. The child interacts via REST endpoints (`/pairing/initiate` and `/pairing/confirm`), and the **Backend emits real-time events to the parent's room**.

---

## 2. Connection & Authentication Handshake

### 2.1 Connection Details
- **Server URL**: `ws://localhost:5000` (Local) / `wss://api.scudokid.com` (Production)
- **Supported Transports**: `["websocket", "polling"]`
- **Reconnection Settings**: `reconnection: true`, `reconnectionAttempts: 10`, `reconnectionDelay: 2000`

### 2.2 Token Transmission
The backend handshake middleware (`socketHandshake`) checks for the JWT access token in the following order:
1. **`auth.token`** *(Recommended)*:
   ```javascript
   const socket = io("https://api.scudokid.com", {
     auth: { token: "<ACCESS_TOKEN>" }
   });
   ```
2. **`query.token`**:
   ```javascript
   const socket = io("https://api.scudokid.com?token=<ACCESS_TOKEN>");
   ```
3. **`headers.authorization`**:
   ```javascript
   const socket = io("https://api.scudokid.com", {
     extraHeaders: { Authorization: "Bearer <ACCESS_TOKEN>" }
   });
   ```

### 2.3 Handshake Error Codes
If connection fails, the socket emits a `connect_error` event with one of the following error messages:

| Error Message | Cause | Resolution |
| :--- | :--- | :--- |
| `"No authentication token"` | Token was not supplied in `auth`, `query`, or `headers`. | Pass a valid JWT token before connecting. |
| `"Invalid or expired token"` | JWT verification failed or token expired. | Refresh access token via auth endpoint and reconnect. |
| `"Account is deactivated, suspended, or session was revoked"` | User/child record no longer exists or session was invalidated. | Terminate local session and re-login / re-pair. |

---

## 3. Pairing Lifecycle Events Catalog

These events are emitted by the backend to the parent room (`user:<parentId>`) during the 2-step pairing handshake.

### 3.1 Event: `child:pairing_started`
- **Direction**: Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Fired when the child device calls `POST /api/v1/pairing/initiate`.
- **Purpose**: Informs the parent portal that a child device has entered the code, allowing the parent portal to display an active loading state.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "childName": "Alex Doe",
  "status": "pairing",
  "deviceInfo": {
    "deviceName": "Alex's Galaxy A53",
    "model": "SM-A536B",
    "os": "Android 14",
    "deviceId": "hardware-unique-uuid-992384"
  },
  "timestamp": "2026-09-28T22:20:00.000Z",
  "message": "Pairing in progress with Alex Doe's device..."
}
```

| Property | Type | Description |
| :--- | :--- | :--- |
| `childId` | `string` (UUID) | Unique identifier of the child profile being paired. |
| `childName` | `string` | Display name of the child. |
| `status` | `string` | Constant `"pairing"`. |
| `deviceInfo` | `object` \| `null` | Hardware details supplied by the child device. |
| `timestamp` | `string` (ISO 8601) | Time when the initiation was processed. |
| `message` | `string` | Human-readable status message. |

---

### 3.2 Event: `child:pairing_success`
- **Direction**: Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Fired when the child device calls `POST /api/v1/pairing/confirm`.
- **Purpose**: Informs the parent portal that the device is successfully registered, linked in the database, and issued a permanent token.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "childName": "Alex Doe",
  "status": "connected",
  "isLinked": true,
  "linkedAt": "2026-09-28T22:20:05.000Z",
  "deviceInfo": {
    "deviceName": "Alex's Galaxy A53",
    "model": "SM-A536B",
    "os": "Android 14",
    "deviceId": "hardware-unique-uuid-992384",
    "fcmToken": "fP90_xZ2a:APA91bH..."
  },
  "timestamp": "2026-09-28T22:20:05.000Z",
  "message": "Alex Doe's device has been linked successfully!"
}
```

| Property | Type | Description |
| :--- | :--- | :--- |
| `childId` | `string` (UUID) | Unique identifier of the child profile. |
| `childName` | `string` | Display name of the child. |
| `status` | `string` | Constant `"connected"`. |
| `isLinked` | `boolean` | Flag set to `true`. |
| `linkedAt` | `string` (ISO 8601) | Timestamp when the database record was updated. |
| `deviceInfo` | `object` | Confirmed hardware metadata and FCM token. |
| `timestamp` | `string` (ISO 8601) | Time when the event was emitted. |
| `message` | `string` | Human-readable confirmation message. |

---

### 3.3 Event: `child:device_unpaired`
- **Direction**: Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Fired when a parent unpairs a device via `POST /api/v1/pairing/child/:childId/unpair`.
- **Purpose**: Notifies parent dashboard sessions to update the child status to unlinked.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "childName": "Alex Doe",
  "isLinked": false,
  "timestamp": "2026-09-28T22:25:00.000Z",
  "message": "Alex Doe's device has been unpaired."
}
```

---

## 4. Post-Pairing Telemetry Events Catalog

Once paired, the child mobile app connects its own Socket.IO client using the Child JWT and can emit live telemetry streams.

### 4.1 Event: `child:battery_update`
- **Direction**: Child Device $\rightarrow$ Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Fired whenever the child's battery level changes or charging status flips.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "batteryLevel": 78,
  "isCharging": true,
  "timestamp": "2026-09-28T22:30:00.000Z"
}
```

| Property | Type | Validation / Constraints |
| :--- | :--- | :--- |
| `childId` | `string` (UUID) | Required. Must match authenticated child ID. |
| `batteryLevel` | `number` | Integer between `0` and `100`. |
| `isCharging` | `boolean` | `true` if connected to charger, `false` otherwise. |
| `timestamp` | `string` (ISO 8601) | Captured timestamp. |

---

### 4.2 Event: `child:location_update`
- **Direction**: Child Device $\rightarrow$ Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Periodic live GPS tracking broadcast.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "latitude": 37.774929,
  "longitude": -122.419416,
  "accuracy": 5.2,
  "speed": 1.4,
  "timestamp": "2026-09-28T22:30:00.000Z"
}
```

---

### 4.3 Event: `child:sos_triggered`
- **Direction**: Child Device $\rightarrow$ Backend $\rightarrow$ Parent Client (`user:<parentId>`)
- **Trigger**: Emergency panic button activation on the child device.
- **Priority**: High / Critical.

#### Event Payload Schema
```json
{
  "childId": "8db2e4c8-ded8-4550-a075-58855f3c5e18",
  "childName": "Alex Doe",
  "location": {
    "latitude": 37.774929,
    "longitude": -122.419416
  },
  "batteryLevel": 42,
  "timestamp": "2026-09-28T22:35:00.000Z",
  "message": "EMERGENCY: SOS panic button pressed by child."
}
```

---

## 5. Client Socket Contracts (Socket-Only Implementation)

### 5.1 Parent Client Socket Contract (JavaScript / TypeScript)

```typescript
import { io, Socket } from "socket.io-client";

class ParentSocketManager {
  private socket: Socket | null = null;

  connect(serverUrl: string, parentToken: string): void {
    if (this.socket?.connected) return;

    this.socket = io(serverUrl, {
      auth: { token: parentToken },
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 2000,
    });

    this.socket.on("connect", () => {
      console.log("[ParentSocket] Connected:", this.socket?.id);
    });

    this.socket.on("connect_error", (error) => {
      console.error("[ParentSocket] Auth error:", error.message);
    });
  }

  // Listeners for pairing lifecycle
  onPairingStarted(callback: (payload: PairingStartedPayload) => void): void {
    this.socket?.on("child:pairing_started", callback);
  }

  onPairingSuccess(callback: (payload: PairingSuccessPayload) => void): void {
    this.socket?.on("child:pairing_success", callback);
  }

  onDeviceUnpaired(callback: (payload: DeviceUnpairedPayload) => void): void {
    this.socket?.on("child:device_unpaired", callback);
  }

  // Listeners for child telemetry
  onBatteryUpdate(callback: (payload: BatteryUpdatePayload) => void): void {
    this.socket?.on("child:battery_update", callback);
  }

  onLocationUpdate(callback: (payload: LocationUpdatePayload) => void): void {
    this.socket?.on("child:location_update", callback);
  }

  onSosTriggered(callback: (payload: SosAlertPayload) => void): void {
    this.socket?.on("child:sos_triggered", callback);
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const parentSocketManager = new ParentSocketManager();
```

---

### 5.2 Child Client Socket Contract (JavaScript / TypeScript / React Native)

```typescript
import { io, Socket } from "socket.io-client";

class ChildSocketManager {
  private socket: Socket | null = null;

  connect(serverUrl: string, childToken: string): void {
    if (this.socket?.connected) return;

    this.socket = io(serverUrl, {
      auth: { token: childToken },
      transports: ["websocket"],
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 3000,
    });

    this.socket.on("connect", () => {
      console.log("[ChildSocket] Connected:", this.socket?.id);
    });

    this.socket.on("connect_error", (error) => {
      console.error("[ChildSocket] Connection error:", error.message);
    });
  }

  // Emitters for telemetry
  emitBatteryUpdate(childId: string, batteryLevel: number, isCharging: boolean): void {
    this.socket?.emit("child:battery_update", {
      childId,
      batteryLevel,
      isCharging,
      timestamp: new Date().toISOString(),
    });
  }

  emitLocationUpdate(childId: string, coords: { latitude: number; longitude: number; accuracy: number; speed?: number }): void {
    this.socket?.emit("child:location_update", {
      childId,
      ...coords,
      timestamp: new Date().toISOString(),
    });
  }

  emitSosAlert(childId: string, childName: string, location: { latitude: number; longitude: number }, batteryLevel?: number): void {
    this.socket?.emit("child:sos_triggered", {
      childId,
      childName,
      location,
      batteryLevel: batteryLevel ?? null,
      timestamp: new Date().toISOString(),
      message: "Emergency SOS triggered by child device.",
    });
  }

  disconnect(): void {
    this.socket?.disconnect();
    this.socket = null;
  }
}

export const childSocketManager = new ChildSocketManager();
```

---

## 6. Security & Stability Policies

1. **Periodic Session Revalidation**: The backend runs a background check every 5 minutes (`REVALIDATE_INTERVAL_MS = 300000`). If a parent or child account is deactivated or unlinked while a socket is open, the server terminates the socket connection with `socket.disconnect(true)`.
2. **Access Isolation**: Sockets cannot emit arbitrary messages to other users. All inter-user messages are routed server-side through validated rooms (`user:<parentId>`).
3. **Stateless Reconnect**: Upon network re-establishment, the client re-sends the JWT token in the handshake, ensuring tokens that expired during offline periods are rejected immediately upon reconnection.
