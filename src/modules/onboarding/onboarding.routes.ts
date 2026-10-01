import { Router } from "express";
import {
  step1Parent,
  step2Child,
  getStatus,
  getChildDevice,
  regenerateChildCode,
} from "./onboarding.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Step 1: Parent details (name, phone no, country, city, relationship, image)
router.post("/step-1", authMiddleware, authorizeRoles([UserRoles.PARENT]), step1Parent);

// Step 2: Child details (name, date of birth, gender, phone-no, image)
router.post("/step-2", authMiddleware, authorizeRoles([UserRoles.PARENT]), step2Child);

// Step 3: Get child device pairing details, 6-character code & QR code (valid 10 min)
router.get(
  "/child/:childId/device",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildDevice,
);

// Step 3: Regenerate fresh pairing code & QR code (valid 10 min)
router.post(
  "/child/:childId/regenerate-code",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  regenerateChildCode,
);

// Get current onboarding progress and details
router.get("/status", authMiddleware, authorizeRoles([UserRoles.PARENT]), getStatus);

export default router;
