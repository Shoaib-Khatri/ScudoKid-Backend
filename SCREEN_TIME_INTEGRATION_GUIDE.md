# ScudoKid - Screen Time Management Integration Guide

This guide documents the architecture, database models, REST APIs, real-time WebSocket events, FCM push payloads, and React Native client implementation details for the **Screen Time Management** feature in ScudoKid.

---

## 1. Feature Highlights

1. **Daily & Weekend Limits**:
   - Parents configure daily screen time limits in minutes (e.g., 120 mins on weekdays, 180 mins on weekends).
2. **Limit Exceeded Actions**:
   - Parents can grant bonus time (+15, +30, +60 minutes) for today.
   - Parents can allow continued usage (`allowContinueUsageToday`) without limits for the remainder of today.
   - Automatic rollover at midnight (resets bonus minutes and continue usage flag).
3. **Screen Time Routines**:
   - Scheduled restriction windows (e.g., **Bedtime Routine**: 21:00 to 07:00, **School Time**: 08:00 to 14:00) with selectable days of the week (`MON`, `TUE`, etc.).
   - Automatically marks the device as locked when current time falls within active routine windows.
4. **Child Time Requests**:
   - Child can submit requests for extra minutes with an optional reason.
   - Real-time socket emission to the parent's dashboard (`parent:screen_time_request`).
5. **Parent Request Resolution**:
   - Parent can accept (with custom granted minutes) or reject the request.
   - Accepting immediately credits the bonus time to today's allowed minutes and triggers a high-priority push notification and socket unlock to the child device.
6. **Usage Analytics & Telemetry**:
   - Tracks **Phone Unlocks (today)**.
   - Tracks **Total screen time used today** (in seconds and minutes).
   - Tracks **Allowed screen time today** and **Remaining screen time today**.
   - Integrated with child boot policies (`GET /api/v1/child/policies`).

---

## 2. Real-Time Socket Events & FCM Push

### WebSocket Events (`SOCKET_EVENTS`)

| Event Constant | Channel / Direction | Trigger | Payload |
| :--- | :--- | :--- | :--- |
| `device:screen_time_limit_updated` | Server &rarr; Child Device | Parent updates daily/weekend limit | `{ dailyLimitMinutes, weekendLimitMinutes, isEnabled, summary }` |
| `device:screen_time_bonus_granted` | Server &rarr; Child Device | Parent grants bonus time or accepts request | `{ summary, childName }` |
| `device:screen_time_allow_continue` | Server &rarr; Child Device | Parent allows continued device usage | `{ childId }` |
| `device:screen_time_routine_updated`| Server &rarr; Child Device | Parent creates or modifies a routine | `{ action: "CREATED"\|"UPDATED", routine }` |
| `device:screen_time_routine_deleted`| Server &rarr; Child Device | Parent deletes a routine | `{ routineId }` |
| `parent:screen_time_request` | Server &rarr; Parent Room (`user:<parentId>`) | Child submits request for more time | `{ request, child: { id, name }, timestamp }` |
| `parent:screen_time_telemetry_synced` | Server &rarr; Parent Room (`user:<parentId>`) | Child reports screen time / unlock count | `{ childId, childName, screenTimeSeconds, usedMinutesToday, remainingMinutesToday, unlockCountToday, isLimitExceeded, isLockedDueToScreenTime, date, timestamp }` |

### Child Sockets (Client &rarr; Server)

| Socket Event | Direction | Purpose |
| :--- | :--- | :--- |
| `screen_time:telemetry_sync` | Child &rarr; Server | Periodic real-time sync of daily screen time seconds and unlock count |
| `screen_time:request_time` | Child &rarr; Server | Child requests more screen time via socket |

---

## 3. REST API Reference

Base URL: `http://<SERVER_IP>:5000/api/v1/screen-time`

### 3.1 Parent Endpoints (Requires Parent Bearer Token)

#### 1. Get Screen Time Summary & Today's Analytics
- **Endpoint**: `GET /api/v1/screen-time/:childId/summary`
- **Response**:
```json
{
  "meta": {
    "status": 200,
    "message": "Screen time summary calculated successfully."
  },
  "data": {
    "childId": "e2fa9055-1f63-4ce4-8e10-38827fa6c2b1",
    "date": "2026-11-04",
    "dailyLimitMinutes": 120,
    "allowedMinutesToday": 150,
    "bonusMinutesToday": 30,
    "screenTimeSeconds": 5400,
    "usedMinutesToday": 90,
    "remainingMinutesToday": 60,
    "unlockCountToday": 14,
    "isLimitExceeded": false,
    "allowContinueUsageToday": false,
    "isLockedDueToScreenTime": false,
    "isPolicyEnabled": true,
    "activeRoutines": [
      {
        "id": "7b8f9e21-5a3d-4c8e-a9b1-0f1c2d3e4f5a",
        "name": "Bedtime Routine",
        "startTime": "21:00",
        "endTime": "07:00",
        "daysOfWeek": ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
        "isEnabled": true,
        "action": "LOCK_DEVICE"
      }
    ],
    "pendingRequestsCount": 0
  }
}
```

#### 2. Set Daily & Weekend Screen Time Limits
- **Endpoint**: `POST /api/v1/screen-time/:childId/limit`
- **Request Body**:
```json
{
  "dailyLimitMinutes": 120,
  "weekendLimitMinutes": 180,
  "isEnabled": true
}
```

#### 3. Grant Bonus Time or Allow Continued Usage
- **Endpoint**: `POST /api/v1/screen-time/:childId/bonus`
- **Request Body (Grant Extra Minutes)**:
```json
{
  "minutes": 30
}
```
- **Request Body (Allow Continued Usage Today)**:
```json
{
  "allowContinueUsage": true
}
```

#### 4. List Screen Time Routines
- **Endpoint**: `GET /api/v1/screen-time/:childId/routines`

#### 5. Create a Routine
- **Endpoint**: `POST /api/v1/screen-time/:childId/routines`
- **Request Body**:
```json
{
  "name": "Bedtime",
  "startTime": "21:30",
  "endTime": "06:30",
  "daysOfWeek": ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
  "isEnabled": true,
  "action": "LOCK_DEVICE"
}
```

#### 6. Update a Routine
- **Endpoint**: `PATCH /api/v1/screen-time/:childId/routines/:routineId`
- **Request Body**:
```json
{
  "startTime": "22:00",
  "isEnabled": true
}
```

#### 7. Delete a Routine
- **Endpoint**: `DELETE /api/v1/screen-time/:childId/routines/:routineId`

#### 8. View Child Extra Time Requests
- **Endpoint**: `GET /api/v1/screen-time/:childId/requests?status=PENDING`

#### 9. Resolve Extra Time Request (Accept or Reject)
- **Endpoint**: `PATCH /api/v1/screen-time/:childId/requests/:requestId`
- **Request Body (Accept)**:
```json
{
  "status": "ACCEPTED",
  "grantedMinutes": 30,
  "responseNote": "Approved for homework"
}
```
- **Request Body (Reject)**:
```json
{
  "status": "REJECTED",
  "responseNote": "Limit reached for today"
}
```

---

### 3.2 Child Device Endpoints (Requires Child Bearer Token)

#### 1. Fetch Live Screen Time Status & Limits
- **Endpoint**: `GET /api/v1/screen-time/status`
- Or via `GET /api/v1/child/policies` (included under the `screenTime` property).

#### 2. Submit Extra Time Request
- **Endpoint**: `POST /api/v1/screen-time/request`
- **Request Body**:
```json
{
  "requestedMinutes": 30,
  "reason": "Need extra time to finish my assignment"
}
```

#### 3. Sync Screen Time & Unlock Count Telemetry
- **Endpoint**: `POST /api/v1/screen-time/telemetry`
- **Request Body**:
```json
{
  "screenTimeSeconds": 3600,
  "unlockCount": 15,
  "date": "2026-11-04"
}
```

---

## 4. React Native Client Implementation

### 4.1 Tracking Screen Time & Unlocks (Android)

On Android, create a Native Module or Foreground Service to capture:
1. **Screen On / Screen Off**:
   - Register a `BroadcastReceiver` listening for `Intent.ACTION_SCREEN_ON`, `Intent.ACTION_SCREEN_OFF`.
2. **Phone Unlocks**:
   - Listen for `Intent.ACTION_USER_PRESENT` in Android:
```java
public class UnlockReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (Intent.ACTION_USER_PRESENT.equals(intent.getAction())) {
            // Increment today's unlock count in SharedPreferences or SQLite
            ScreenTimeTracker.incrementUnlockCount(context);
        }
    }
}
```

### 4.2 Local Evaluation & Enforcement (Zero-Latency)

To prevent children from bypassing screen time when offline, cache the screen time summary locally:

```typescript
// screenTimeManager.ts
import AsyncStorage from '@react-native-async-storage/async-storage';
import { socket } from './socket';
import { api } from './api';

export interface LocalScreenTimeState {
  allowedMinutesToday: number;
  bonusMinutesToday: number;
  allowContinueUsageToday: boolean;
  isPolicyEnabled: boolean;
  activeRoutines: Array<{ startTime: string; endTime: string; daysOfWeek: string[]; isEnabled: boolean }>;
}

export const syncTelemetryWithServer = async (screenTimeSeconds: number, unlockCount: number) => {
  try {
    // 1. Send via WebSocket if connected (instant)
    if (socket?.connected) {
      socket.emit('screen_time:telemetry_sync', {
        screenTimeSeconds,
        unlockCount,
      });
      return;
    }

    // 2. Fallback to HTTP REST
    await api.post('/screen-time/telemetry', {
      screenTimeSeconds,
      unlockCount,
    });
  } catch (error) {
    console.warn('[ScreenTime] Telemetry sync deferred:', error);
  }
};
```

### 4.3 Handling Push & Socket Events

```typescript
// screenTimeSocketListener.ts
import { socket } from './socket';
import { lockDeviceOverlay, unlockDeviceOverlay } from './deviceLock';

export const registerScreenTimeListeners = () => {
  // Bonus time granted by parent -> instantly unlock device
  socket.on('device:screen_time_bonus_granted', (data) => {
    console.log('[ScreenTime] Bonus time granted:', data);
    unlockDeviceOverlay();
  });

  // Continued usage allowed
  socket.on('device:screen_time_allow_continue', () => {
    console.log('[ScreenTime] Continued usage allowed');
    unlockDeviceOverlay();
  });

  // Limits updated
  socket.on('device:screen_time_limit_updated', (data) => {
    console.log('[ScreenTime] Limits updated:', data);
    if (data.summary?.isLockedDueToScreenTime) {
      lockDeviceOverlay('Daily screen time limit reached');
    }
  });
};
```

### 4.4 Child Requesting Extra Screen Time

```typescript
// RequestScreenTimeModal.tsx
import React, { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, Alert } from 'react-native';
import { api } from './api';

export const RequestScreenTimeModal = ({ onClose }: { onClose: () => void }) => {
  const [minutes, setMinutes] = useState(15);
  const [reason, setReason] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async () => {
    setLoading(true);
    try {
      await api.post('/screen-time/request', {
        requestedMinutes: minutes,
        reason,
      });
      Alert.alert('Request Sent', 'Your request has been sent to your parent for approval.');
      onClose();
    } catch (err: any) {
      Alert.alert('Error', err?.response?.data?.meta?.message || 'Failed to submit request');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={{ padding: 20 }}>
      <Text style={{ fontSize: 18, fontWeight: 'bold' }}>Ask for More Screen Time</Text>
      <View style={{ flexDirection: 'row', marginVertical: 12 }}>
        {[15, 30, 45, 60].map((m) => (
          <TouchableOpacity
            key={m}
            onPress={() => setMinutes(m)}
            style={{
              padding: 10,
              backgroundColor: minutes === m ? '#3B82F6' : '#E5E7EB',
              borderRadius: 8,
              marginRight: 8,
            }}
          >
            <Text style={{ color: minutes === m ? '#FFF' : '#000' }}>+{m}m</Text>
          </TouchableOpacity>
        ))}
      </View>
      <TextInput
        placeholder="Reason (optional, e.g. finishing homework)"
        value={reason}
        onChangeText={setReason}
        style={{ borderWidth: 1, borderColor: '#D1D5DB', borderRadius: 8, padding: 10, marginBottom: 16 }}
      />
      <TouchableOpacity
        onPress={handleSubmit}
        disabled={loading}
        style={{ backgroundColor: '#10B981', padding: 14, borderRadius: 8, alignItems: 'center' }}
      >
        <Text style={{ color: '#FFF', fontWeight: 'bold' }}>{loading ? 'Submitting...' : 'Send Request'}</Text>
      </TouchableOpacity>
    </View>
  );
};
```

