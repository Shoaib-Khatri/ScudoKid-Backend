import { Router } from "express";
import { getAllChildrenHandler, getChildByIdHandler } from "./child.controller";
import { authMiddleware } from "../../middleware/auth.middleware";

const router = Router();

router.get("/all", authMiddleware, getAllChildrenHandler);
router.get("/:childId", authMiddleware, getChildByIdHandler);

export default router;
