import { Router } from "express";
import { getAllChildrenHandler, getChildByIdHandler } from "./child.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

router.get("/all", authMiddleware, authorizeRoles([UserRoles.PARENT]), getAllChildrenHandler);
router.get("/:childId", authMiddleware, authorizeRoles([UserRoles.PARENT]), getChildByIdHandler);

export default router;
