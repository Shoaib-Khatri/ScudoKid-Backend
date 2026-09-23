import { Router } from "express";
import authRoutes from "../modules/auth/auth.routes";
import onboardingRoutes from "../modules/onboarding/onboarding.routes";
import pairingRoutes from "../modules/pairing/pairing.routes";
import { validateRoute } from "../middleware/validate.middleware";

const router = Router();

// 1. Centralized Automatic Route Validation
router.use(validateRoute);

// 2. Module Routes
router.use("/auth", authRoutes);
router.use("/onboarding", onboardingRoutes);
router.use("/pairing", pairingRoutes);

export default router;
