import { Router } from "express";
import {
  initiatePairingHandler,
  confirmPairingHandler,
  unpairChildHandler,
} from "./pairing.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// 1. Child device initiates pairing (scans QR or enters 6-char code) -> broadcasts loading state to parent portal
router.post("/initiate", initiatePairingHandler);

// 2. Child device confirms and finalizes pairing -> links device, issues child token, broadcasts success to parent
router.post("/confirm", confirmPairingHandler);

// 3. Parent unlinks a child's paired device
router.post(
  "/child/:childId/unpair",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  unpairChildHandler,
);

export default router;
