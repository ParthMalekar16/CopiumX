
import { prisma } from "../../config/database";
import { getMarketPriceSnapshot } from "../market/market.service";
import { settleLoansOnRead } from "../wallet/loan.liquidation";
import { activeLoanDebt, LoanDecimal as Decimal } from "../wallet/loan.math";

export async function getPortfolio(userId: string) {
    await settleLoansOnRead(userId);
    // 1. Fetch the user's wallet
    const [wallet, holdings, loans] = await prisma.$transaction([
        prisma.wallet.findUnique({ where: { userId } }),
        // 2. Fetch all cryptocurrency holdings
        prisma.holding.findMany({
            where: { userId, quantity: { gt: 0 } },
            include: { asset: { select: { symbol: true, name: true } } },
        }),
        prisma.loan.findMany({ where: { userId, status: "ACTIVE" }, orderBy: { dueAt: "asc" } }),
    ], { isolationLevel: "RepeatableRead" });
    const now = new Date();

    if (!wallet) {
        throw new Error("Wallet not found");
    }

    // 3. Fetch current market prices
    const marketPrices = holdings.length > 0 ? (await getMarketPriceSnapshot()).quotes : [];

    // Create a lookup table using cryptocurrency symbols
    const priceMap = new Map(
        marketPrices.map((item) => [item.symbol, item])
    );

    // 4. Calculate the value of each holding
    let holdingsValue = new Decimal(0);
    let totalCostBasis = new Decimal(0);

    const portfolioHoldings = holdings.map((holding) => {
        const quantity = new Decimal(holding.quantity.toString());

        const averageBuyPrice = new Decimal(
            holding.averageBuyPrice.toString()
        );

        const marketData = priceMap.get(holding.asset.symbol);

        if (marketData?.price == null) {
            throw new Error(
                `Market price unavailable for ${holding.asset.symbol}`
            );
        }

        const currentPrice = new Decimal(marketData.price);

        const marketValue = quantity
            .mul(currentPrice)
            .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

        const costBasis = quantity
            .mul(averageBuyPrice)
            .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

        const unrealizedPnl = marketValue.minus(costBasis);

        holdingsValue = holdingsValue.plus(marketValue);
        totalCostBasis = totalCostBasis.plus(costBasis);

        const unrealizedPnlPercent = costBasis.isZero()
            ? new Decimal(0)
            : unrealizedPnl
                .div(costBasis)
                .mul(100)
                .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

        return {
            symbol: holding.asset.symbol,
            name: holding.asset.name,
            quantity: quantity.toString(),
            averageBuyPrice: averageBuyPrice.toString(),
            currentPrice: currentPrice.toString(),
            marketValue: marketValue.toString(),
            costBasis: costBasis.toString(),
            unrealizedPnl: unrealizedPnl.toString(),
            unrealizedPnlPercent: unrealizedPnlPercent.toString(),
        };
    });

    // 5. Calculate total portfolio value
    const cashBalance = new Decimal(wallet.balance.toString());

    const totalPortfolioValue = cashBalance.plus(holdingsValue);
    const loanDebt = activeLoanDebt(loans, now);

    const totalUnrealizedPnl = holdingsValue.minus(totalCostBasis);

    return {
        currency: wallet.currency,
        cashBalance: cashBalance.toString(),
        holdingsValue: holdingsValue.toString(),
        totalPortfolioValue: totalPortfolioValue.toString(),
        netWorth: totalPortfolioValue.minus(loanDebt).toFixed(),
        loanDebt: loanDebt.toFixed(),
        nextLoanDueAt: loans[0]?.dueAt.toISOString() ?? null,
        totalCostBasis: totalCostBasis.toString(),
        totalUnrealizedPnl: totalUnrealizedPnl.toString(),
        holdings: portfolioHoldings,
    };
}
