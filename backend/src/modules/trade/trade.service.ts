
import Decimal from "decimal.js";

import { prisma } from "../../config/database";
import { getFreshMarketPrice } from "../market/market.service";

import type { TradeInput } from "./trade.validation";
import { assertLoanAccountCurrent } from "../wallet/loan.account";
import { settleOverdueLoans } from "../wallet/loan.liquidation";

export async function executeTrade(
    userId: string,
    input: TradeInput
) {
    const tradeRequest = { userId, idempotencyKey: input.idempotencyKey };
    const alreadyProcessed = "This trade request has already been processed";
    const existingTrade = await prisma.trade.findUnique({
        where: { userId_idempotencyKey: tradeRequest },
        select: { id: true },
    });
    if (existingTrade) throw new Error(alreadyProcessed);

    await settleOverdueLoans(userId);
    // 1. Fetch the latest cryptocurrency price
    const price = await getFreshMarketPrice(input.symbol);

    // 2. Convert quantity into Decimal
    const quantity = new Decimal(input.quantity);

    // 3. Calculate transaction value
    const total = quantity
        .mul(price)
        .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

    if (total.lte(0)) {
        throw new Error("Trade value is too small");
    }

    // 4. Execute the trade inside a database transaction
    const result = await prisma.$transaction(async (tx) => {

        // Serialize a user's buys and sells before touching any holdings.
        const wallets = await tx.$queryRaw<{ id: string }[]>`
            SELECT "id" FROM "Wallet" WHERE "userId" = ${userId} FOR UPDATE
        `;
        if (!wallets.length) throw new Error("Wallet not found");
        await assertLoanAccountCurrent(tx, userId, new Date());

        const duplicate = await tx.trade.findUnique({
            where: { userId_idempotencyKey: tradeRequest },
            select: { id: true },
        });
        if (duplicate) throw new Error(alreadyProcessed);

        // Find the cryptocurrency
        const asset = await tx.asset.findUnique({
            where: {
                symbol: input.symbol,
            },
        });

        if (!asset) {
            throw new Error("Asset not found");
        }

        // ==========================================
        // BUY
        // ==========================================

        if (input.side === "BUY") {

            // Deduct money only if the wallet has sufficient funds
            const deduction = await tx.wallet.updateMany({
                where: {
                    userId,
                    balance: {
                        gte: total.toFixed(8),
                    },
                },
                data: {
                    balance: {
                        decrement: total.toFixed(8),
                    },
                },
            });

            if (deduction.count === 0) {
                throw new Error("Insufficient wallet balance or wallet not found");
            }

            const updatedWallet = await tx.wallet.findUnique({
                where: { userId },
            });

            if (!updatedWallet) {
                throw new Error("Wallet not found");
            }

            // Find existing crypto holding
            const existingHolding = await tx.holding.findUnique({
                where: {
                    userId_assetId: {
                        userId,
                        assetId: asset.id,
                    },
                },
            });

            let updatedHolding;

            if (existingHolding) {
                const oldQuantity = new Decimal(
                    existingHolding.quantity.toString()
                );

                const newQuantity = oldQuantity.plus(quantity);

                // Calculate weighted average purchase price
                const oldValue = oldQuantity.mul(
                    existingHolding.averageBuyPrice.toString()
                );

                const newAveragePrice = oldValue
                    .plus(total)
                    .div(newQuantity)
                    .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

                updatedHolding = await tx.holding.update({
                    where: { id: existingHolding.id },
                    data: {
                        quantity: newQuantity.toFixed(12),
                        averageBuyPrice: newAveragePrice.toFixed(8),
                    },
                });
            } else {
                updatedHolding = await tx.holding.create({
                    data: {
                        userId,
                        assetId: asset.id,
                        quantity: quantity.toFixed(12),
                        averageBuyPrice: price
                            .toDecimalPlaces(8)
                            .toFixed(8),
                    },
                });
            }

            // Record the BUY trade
            const trade = await tx.trade.create({
                data: {
                    userId,
                    assetId: asset.id,
                    side: "BUY",
                    quantity: quantity.toFixed(12),
                    price: price.toFixed(8),
                    total: total.toFixed(8),
                    fee: "0",
                    idempotencyKey: input.idempotencyKey,
                },
            });

            // Record the wallet deduction
            await tx.ledgerEntry.create({
                data: {
                    walletId: updatedWallet.id,
                    type: "TRADE_BUY",
                    amount: total.negated().toFixed(8),
                    balanceAfter: updatedWallet.balance,
                    description: `Bought ${quantity.toString()} ${input.symbol}`,
                    referenceId: trade.id,
                },
            });

            return {
                updatedWallet,
                trade,
                realizedPnl: null,
            };
        }

        // ==========================================
        // SELL
        // ==========================================

        // Find the user's existing holding
        const existingHolding = await tx.holding.findUnique({
            where: {
                userId_assetId: {
                    userId,
                    assetId: asset.id,
                },
            },
        });

        if (!existingHolding) {
            throw new Error("You do not own this cryptocurrency");
        }

        const holdingQuantity = new Decimal(
            existingHolding.quantity.toString()
        );

        // Calculate cost basis and realized profit/loss
        const costBasis = quantity
            .mul(existingHolding.averageBuyPrice.toString())
            .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

        const realizedPnl = total.minus(costBasis)
            .toDecimalPlaces(8, Decimal.ROUND_HALF_UP);

        // Atomically reduce the holding.
        // The quantity condition prevents overselling.
        const holdingUpdate = await tx.holding.updateMany({
            where: {
                id: existingHolding.id,
                quantity: {
                    gte: quantity.toFixed(12),
                },
            },
            data: {
                quantity: {
                    decrement: quantity.toFixed(12),
                },
            },
        });

        if (holdingUpdate.count === 0) {
            throw new Error("Insufficient cryptocurrency holdings");
        }

        // Preserve the holding if some quantity remains.
        // Remove it if the entire holding was sold.
        const updatedHolding = await tx.holding.findUnique({
            where: { id: existingHolding.id },
        });

        if (
            updatedHolding &&
            new Decimal(updatedHolding.quantity.toString()).isZero()
        ) {
            await tx.holding.delete({
                where: { id: existingHolding.id },
            });
        }

        // Credit the wallet with the sale proceeds
        const credit = await tx.wallet.updateMany({
            where: { userId },
            data: {
                balance: {
                    increment: total.toFixed(8),
                },
            },
        });

        if (credit.count === 0) {
            throw new Error("Wallet not found");
        }

        const updatedWallet = await tx.wallet.findUnique({
            where: { userId },
        });

        if (!updatedWallet) {
            throw new Error("Wallet not found");
        }

        // Record the SELL trade
        const trade = await tx.trade.create({
            data: {
                userId,
                assetId: asset.id,
                side: "SELL",
                quantity: quantity.toFixed(12),
                price: price.toFixed(8),
                total: total.toFixed(8),
                fee: "0",
                realizedPnl: realizedPnl.toFixed(8),
                idempotencyKey: input.idempotencyKey,
            },
        });

        // Record the wallet credit
        await tx.ledgerEntry.create({
            data: {
                walletId: updatedWallet.id,
                type: "TRADE_SELL",
                amount: total.toFixed(8),
                balanceAfter: updatedWallet.balance,
                description: `Sold ${quantity.toString()} ${input.symbol}`,
                referenceId: trade.id,
            },
        });

        return {
            updatedWallet,
            trade,
            realizedPnl,
        };
    });

    // 5. Return the trade result
    return {
        tradeId: result.trade.id,
        symbol: input.symbol,
        side: input.side,
        quantity: quantity.toString(),
        price: price.toString(),
        total: total.toString(),
        remainingBalance: result.updatedWallet.balance.toString(),
        realizedPnl: result.realizedPnl?.toString() ?? null,
    };
}
