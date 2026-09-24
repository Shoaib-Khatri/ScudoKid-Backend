// ==================== DEVICE PAIRING TYPES ====================
export interface IPairingCodeResponse {
  childId: string;
  childName: string;
  isLinked: boolean;
  code: string | null;
  qrCode: string | null;
  expiresAt: Date | string | null;
  expiresInSeconds: number | null;
  linkedAt?: Date | string | null;
  deviceInfo?: Record<string, any> | null;
}

export interface IPairingInitiatePayload {
  code: string;
  deviceInfo?: Record<string, any>;
}

export interface IPairingInitiateResponse {
  valid: boolean;
  childId: string;
  childName: string;
  pairingToken: string;
  expiresInSeconds: number;
  message: string;
}

export interface IPairingConfirmPayload {
  code: string;
  pairingToken: string;
  deviceInfo?: {
    deviceName?: string;
    model?: string;
    os?: string;
    deviceId?: string;
    fcmToken?: string;
    [key: string]: any;
  };
}

export interface IPairedChild {
  id: string;
  name: string;
  parentId: string;
  isLinked: boolean;
  linkedAt?: Date | null;
  deviceInfo?: Record<string, any> | null;
}

export interface IPairingConfirmResponse {
  success: boolean;
  token: string;
  child: IPairedChild;
  message: string;
}

export interface IUnpairResponse {
  childId: string;
  childName: string;
  isLinked: boolean;
  message: string;
}
