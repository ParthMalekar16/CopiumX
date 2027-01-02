
import { Request, Response } from "express";
import { prisma } from "../../config/database";
import { settleLoansOnRead } from "./loan.liquidation";

export async function getWalletController(
    req: Request,
    res: Response
) {
    try {
        // Get the authenticated user's ID
        const userId = req.user?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        await settleLoansOnRead(userId);
        // Find the user's wallet
        const [wallet, latestLiquidation] = await prisma.$transaction([prisma.wallet.findUnique({
            where: {
                userId: userId,
            },
            select: {
                id: true,
                currency: true,
                balance: true,
                createdAt: true,
                updatedAt: true,
            },
        }), prisma.loan.findFirst({
            where: { userId, status: "LIQUIDATED" },
            orderBy: [{ liquidatedAt: "desc" }, { id: "desc" }],
            select: { id: true, liquidatedAt: true },
        })], { isolationLevel: "RepeatableRead" });

        // Check whether the wallet exists
        if (!wallet) {
            return res.status(404).json({
                success: false,
                message: "Wallet not found",
            });
        }

        // Return wallet information
        return res.status(200).json({
            success: true,
            wallet: { ...wallet, latestLiquidation },
        });

    } catch (error) {
        console.error("Get wallet error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}


export async function getWalletTransactionsController(
    req: Request,
    res: Response
) {
    try {
        // Get authenticated user's ID
        const userId = req.user?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        await settleLoansOnRead(userId);
        // Find the user's wallet
        const wallet = await prisma.wallet.findUnique({
            where: {
                userId: userId,
            },
            select: {
                id: true,
            },
        });

        if (!wallet) {
            return res.status(404).json({
                success: false,
                message: "Wallet not found",
            });
        }

        // Retrieve transaction history
        const transactions = await prisma.ledgerEntry.findMany({
            where: {
                walletId: wallet.id,
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        });

        return res.status(200).json({
            success: true,
            totalTransactions: transactions.length,
            transactions,
        });

    } catch (error) {
        console.error("Get transactions error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}
