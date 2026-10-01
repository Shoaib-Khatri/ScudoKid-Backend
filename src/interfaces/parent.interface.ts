import { IChildAttributes } from "./onboarding.interface";

export interface IParentDetailsResponse {
  id: string;
  name: string | null;
  email: string;
  phoneNo: string | null;
  country: string | null;
  city: string | null;
  relationship: string | null;
  image: string | null;
  role: string;
  roleId: number;
  isVerified: boolean;
  onboardingStep: number;
  isOnboarded: boolean;
  children: any[];
  totalChildren: number;
  createdAt?: Date | string;
  updatedAt?: Date | string;
  message?: string;
}
