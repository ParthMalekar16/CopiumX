import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { getLeaderboardController } from "./leaderboard.controller";

const router = Router();

router.get("/", authenticate, getLeaderboardController);

export default router;
