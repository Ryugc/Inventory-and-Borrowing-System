import { Router } from "express";
import { utilizationReport } from "../controllers/reportController.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { Role } from "../types/index.js";
export const reportsRouter = Router();
reportsRouter.get("/utilization", authenticate, authorize(Role.CUSTODIAN), utilizationReport);
