import { Router } from "express";
import {
  register,
  verifyOtp,
  resendOtp,
  login,
  forgotPassword,
  setNewPassword,
  changePassword,
} from "./auth.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

// Register with email, password, and role
router.post("/register", register);

// Verify OTP with userId/email and otp
router.post("/verify-otp", verifyOtp);

// Resend OTP with email or userId
router.post("/resend-otp", resendOtp);

// Login with email and password (no OTP required)
router.post("/login", login);

// Forgot password with email
router.post("/forgot-password", forgotPassword);

// Set new password with password (purely works on token)
router.post("/set-new-password", authMiddleware, setNewPassword);

// Change password with old and new password (requires authentication)
router.post("/change-password", authMiddleware, changePassword);

export default router;
