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

router.post("/register", register);
router.post("/verify-otp", verifyOtp);
router.post("/resend-otp", resendOtp);
router.post("/login", login);
router.post("/forgot-password", forgotPassword);
router.post("/set-new-password", authMiddleware, setNewPassword);
router.post("/change-password", authMiddleware, changePassword);

export default router;
