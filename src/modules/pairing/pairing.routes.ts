import { Router } from "express";
import {
  initiatePairingHandler,
  confirmPairingHandler,
  unpairChildHandler,
} from "./pairing.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";
import { csrfOpenToken } from "../../middleware/csrf.middleware";

const router = Router();

router.post("/initiate", csrfOpenToken, initiatePairingHandler);
router.post("/confirm", csrfOpenToken, confirmPairingHandler);
router.post(
  "/child/:childId/unpair",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  unpairChildHandler,
);

export default router;
