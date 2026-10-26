import { Router } from "express";
import {
  getAllChildrenHandler,
  getChildByIdHandler,
  lockChildDeviceHandler,
  getChildPoliciesHandler,
  getChildPoliciesByParentHandler,
} from "./child.controller";
import { authMiddleware, authorizeRoles, UserRoles } from "../../middleware/auth.middleware";

const router = Router();

// Child device retrieves its own active enforcement policies (remote lock + blocked apps) - Child JWT
// NOTE: Must precede "/:childId" to avoid Express param collision
router.get("/policies", authMiddleware, authorizeRoles([UserRoles.CHILD]), getChildPoliciesHandler);

// Parent retrieves active enforcement policies for a specific linked child - Parent JWT
router.get(
  "/:childId/policies",
  authMiddleware,
  authorizeRoles([UserRoles.PARENT]),
  getChildPoliciesByParentHandler,
);

router.get("/all", authMiddleware, authorizeRoles([UserRoles.PARENT]), getAllChildrenHandler);
router.get("/:childId", authMiddleware, authorizeRoles([UserRoles.PARENT]), getChildByIdHandler);

// Parent remotely locks or unlocks the child's entire device
router.patch("/:childId/lock", authMiddleware, authorizeRoles([UserRoles.PARENT]), lockChildDeviceHandler);

export default router;
