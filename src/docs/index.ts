import { Router, Request, Response } from "express";
import { apiReference } from "@scalar/express-api-reference";
import { openApiSpec } from "./openapi";

const router = Router();

router.get("/openapi.json", (_req: Request, res: Response): void => {
  res.setHeader("Content-Type", "application/json");
  res.json(openApiSpec);
});

router.get("/docs/openapi.json", (_req: Request, res: Response): void => {
  res.setHeader("Content-Type", "application/json");
  res.json(openApiSpec);
});

router.get("/reference", (_req: Request, res: Response): void => {
  res.redirect("/docs");
});

router.use(
  "/docs",
  apiReference({
    spec: {
      content: openApiSpec,
    },
    theme: "purple",
    pageTitle: "ScudoKid API Documentation",
    showSidebar: true,
  }),
);

export const docsRouter = router;
export default docsRouter;
