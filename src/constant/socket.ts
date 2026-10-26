export const SOCKET_EVENTS = {
  PAIRING_STARTED: "child:pairing_started",
  PAIRING_SUCCESS: "child:pairing_success",
  DEVICE_UNPAIRED: "child:device_unpaired",
  PERMISSIONS_UPDATED: "child:permissions_updated",
  DEVICE_PROFILE_UPDATED: "device:profile_updated",
  DEVICE_PERMISSIONS_UPDATED: "device:permissions_updated",
  APP_INSTALLED: "device:app_installed",
  APP_UNINSTALLED: "device:app_uninstalled",
  APPS_SYNCED: "device:apps_synced",
  APP_BLOCKED: "device:app_blocked",
  APP_UNBLOCKED: "device:app_unblocked",
  DEVICE_REMOTE_LOCK: "device:remote_lock",
  DEVICE_REMOTE_UNLOCK: "device:remote_unlock",
  DEVICE_LOCK_ACKNOWLEDGED: "device:lock_acknowledged",
  PARENT_CHILD_LOCK_UPDATED: "parent:child_lock_updated",
} as const;

export const SOCKET_ROOMS = {
  user: (userId: string) => `user:${userId}`,
  device: (deviceId: string) => `device:${deviceId}`,
};
