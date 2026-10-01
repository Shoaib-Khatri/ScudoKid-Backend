import { Router } from "express";
import { getParentProfileHandler } from "./parent.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Retrieve full parent profile, role, and registered children
router.get("/profile", authMiddleware, authorizeRoles([UserRoles.PARENT]), getParentProfileHandler);

export default router;
