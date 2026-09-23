import { Router } from "express";
import {
  step1Parent,
  step2Child,
  getStatus,
  getChildDevice,
  regenerateChildCode,
} from "./onboarding.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

// TODO: ADD ROLE MIDDLEWARE EG. PARENT

// Step 1: Parent details (name, phone no, country, city, relationship, image)
router.post("/step-1", authMiddleware, step1Parent);

// Step 2: Child details (name, date of birth, gender, phone-no, image)
router.post("/step-2", authMiddleware, step2Child);

// Step 3: Get child device pairing details, 6-character code & QR code (valid 10 min)
router.get("/child/:childId/device", authMiddleware, getChildDevice);

// Step 3: Regenerate fresh pairing code & QR code (valid 10 min)
router.post(
  "/child/:childId/regenerate-code",
  authMiddleware,
  regenerateChildCode,
);

// Get current onboarding progress and details
router.get("/status", authMiddleware, getStatus);

export default router;
