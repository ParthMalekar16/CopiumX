import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { executeTradeController } from "./trade.controller";
import { getTradeHistoryController } from "./trade.history.controller";
const router = Router();
// All trade requests require authentication
router.use(authenticate);
router.post("/", executeTradeController);
router.get("/", getTradeHistoryController);

export default router;
