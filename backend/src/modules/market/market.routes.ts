import { Router } from "express";
import { getMarketAssetsController, getMarketCandlesController, getMarketPricesController } from "./market.controller";

const router = Router();

router.get("/prices", getMarketPricesController);
router.get("/assets", getMarketAssetsController);
router.get("/candles", getMarketCandlesController);

export default router;
