
import { prisma } from "../../config/database";

export async function getTradeHistory(
    userId: string,
    page: number,
    limit: number
) {
    const skip = (page - 1) * limit;

    // Fetch trades and total count simultaneously
    const [trades, totalTrades] = await prisma.$transaction([
        prisma.trade.findMany({
            where: {
                userId,
            },
            include: {
                asset: {
                    select: {
                        symbol: true,
                        name: true,
                    },
                },
            },
            orderBy: {
                executedAt: "desc",
            },
            skip,
            take: limit,
        }),

        prisma.trade.count({
            where: {
                userId,
            },
        }),
    ]);

    return {
        trades,
        pagination: {
            currentPage: page,
            pageSize: limit,
            totalTrades,
            totalPages: Math.ceil(totalTrades / limit),
            hasNextPage: page * limit < totalTrades,
            hasPreviousPage: page > 1,
        },
    };
}
