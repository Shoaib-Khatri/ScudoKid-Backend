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
import { csrfOpenToken } from "../../middleware/csrf.middleware";

const router = Router();

router.post("/register", csrfOpenToken, register);
router.post("/verify-otp", csrfOpenToken, verifyOtp);
router.post("/resend-otp", csrfOpenToken, resendOtp);
router.post("/login", csrfOpenToken, login);
router.post("/forgot-password", csrfOpenToken, forgotPassword);
router.post("/set-new-password", authMiddleware, setNewPassword);
router.post("/change-password", authMiddleware, changePassword);

export default router;
