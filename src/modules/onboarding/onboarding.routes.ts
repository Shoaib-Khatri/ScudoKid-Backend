import { Router } from "express";
import { step1Parent, step2Child, getStatus } from "./onboarding.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

// Step 1: Parent details (name, phone no, country, city, relationship, image)
router.post("/step-1", authMiddleware, step1Parent);

// Step 2: Child details (name, date of birth, gender, phone-no, image)
router.post("/step-2", authMiddleware, step2Child);

// Get current onboarding progress and details
router.get("/status", authMiddleware, getStatus);

export default router;
