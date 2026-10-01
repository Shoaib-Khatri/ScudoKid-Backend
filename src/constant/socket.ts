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
} as const;

export const SOCKET_ROOMS = {
  user: (userId: string) => `user:${userId}`,
  device: (deviceId: string) => `device:${deviceId}`,
};
