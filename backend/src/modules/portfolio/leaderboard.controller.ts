import type { Request, Response } from "express";
import { getLeaderboard } from "./leaderboard.service";

export async function getLeaderboardController(_req: Request, res: Response) {
    try {
        const leaderboard = await getLeaderboard();
        return res.set("Cache-Control", "private, no-store").json({ success: true, leaderboard });
    } catch (error) {
        console.error("Leaderboard error:", error);
        return res.status(500).json({ success: false, message: "Unable to load the leaderboard." });
    }
}
