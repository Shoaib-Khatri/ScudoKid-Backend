import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import onboardingRoutes from "../modules/onboarding/onboarding.routes";
import pairingRoutes from "../modules/pairing/pairing.routes";
import childRoutes from "../modules/child/child.routes";
import deviceRoutes from "../modules/device/device.routes";
import appRoutes from "../modules/app/app.routes";
import parentRoutes from "../modules/parent/parent.routes";
import websiteRoutes from "../modules/website/website.routes";
import screenTimeRoutes from "../modules/screenTime/screenTime.routes";
import notificationRoutes from "../modules/notification/notification.routes";
import emergencyRoutes from "../modules/emergency/emergency.routes";
import { validateRoute } from "../middleware/validate.middleware";
import { globalErrorHandler } from "../middleware/errorHandler.middleware";

const router = Router();

// 1. Centralized Automatic Route Validation
router.use(validateRoute);

// 2. Module Routes
router.use("/auth", authRoutes);
router.use("/onboarding", onboardingRoutes);
router.use("/pairing", pairingRoutes);
router.use("/child", childRoutes);
router.use("/device", deviceRoutes);
router.use("/apps", appRoutes);
router.use("/parent", parentRoutes);
router.use("/websites", websiteRoutes);
router.use("/screen-time", screenTimeRoutes);
router.use("/notifications", notificationRoutes);
router.use("/alerts", notificationRoutes);
router.use("/emergency", emergencyRoutes);

// 3. Centralized API Route Error Handler
router.use(globalErrorHandler);

export default router;
