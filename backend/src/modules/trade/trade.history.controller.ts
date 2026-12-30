
import type { Request, Response } from "express";

import { getTradeHistory } from "./trade.history.service";

export async function getTradeHistoryController(
    req: Request,
    res: Response
) {
    try {
        const userId = req.user?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        const page = req.query.page === undefined ? 1 : Number(req.query.page);
        const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);

        if (
            !Number.isSafeInteger(page) ||
            !Number.isSafeInteger(limit) ||
            page < 1 ||
            limit < 1 ||
            limit > 100 ||
            (page - 1) * limit > 2_147_483_647
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid pagination parameters",
            });
        }

        const result = await getTradeHistory(userId, page, limit);

        return res.status(200).json({
            success: true,
            ...result,
        });
    } catch (error) {
        console.error("Get trade history error:", error);
        return res.status(500).json({
            success: false,
            message: "Unable to load trade history",
        });
    }
}
