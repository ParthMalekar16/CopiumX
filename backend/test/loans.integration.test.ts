import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { test } from "node:test";

test("bank loan lifecycle", async (t) => {
    const databaseUrl = process.env.LOAN_TEST_DATABASE_URL;
    assert.ok(databaseUrl, "Set LOAN_TEST_DATABASE_URL to a disposable database with migrations applied");
    process.env.DATABASE_URL = databaseUrl;
    process.env.JWT_SECRET = randomUUID();

    const { default: app } = await import("../src/app");
    const { prisma } = await import("../src/config/database");
    const { generateAccessToken } = await import("../src/utils/token");
    const { setCachedPriceSnapshot } = await import("../src/modules/market/market.cache");
    const { LOAN_TIERS, loanAmounts } = await import("../src/modules/wallet/loan.math");
    const server = app.listen(0, "127.0.0.1");
    const users: string[] = [];
    const suffix = randomUUID().slice(0, 8);
    const asset = await prisma.asset.create({
        data: { symbol: `B${suffix}`, name: "Bank test asset", coingeckoId: `bank-test-${suffix}` },
    });
    t.after(async () => {
        try {
            await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
            await prisma.$transaction([
                prisma.ledgerEntry.deleteMany({ where: { wallet: { userId: { in: users } } } }),
                prisma.trade.deleteMany({ where: { userId: { in: users } } }),
                prisma.holding.deleteMany({ where: { userId: { in: users } } }),
                prisma.loan.deleteMany({ where: { userId: { in: users } } }),
                prisma.wallet.deleteMany({ where: { userId: { in: users } } }),
                prisma.user.deleteMany({ where: { id: { in: users } } }),
                prisma.asset.delete({ where: { id: asset.id } }),
            ]);
        } finally {
            await prisma.$disconnect();
        }
    });
    if (!server.listening) await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const origin = `http://127.0.0.1:${address.port}`;

    async function account(balance: string, holding?: string) {
        const username = `bank${suffix}${users.length}`;
        const user = await prisma.user.create({ data: {
            username, email: `${username}@copiumx.invalid`, wallet: { create: { balance } },
            holdings: holding ? { create: { assetId: asset.id, quantity: holding, averageBuyPrice: "50" } } : undefined,
        } });
        users.push(user.id);
        return user.id;
    }

    async function request(path: string, userId?: string, data?: object) {
        const response = await fetch(origin + path, {
            method: data ? "POST" : "GET",
            headers: {
                ...(userId ? { Cookie: `accessToken=${generateAccessToken(userId)}` } : {}),
                ...(data ? { "Content-Type": "application/json" } : {}),
            },
            body: data ? JSON.stringify(data) : undefined,
        });
        return { status: response.status, body: await response.json() };
    }

    function setPrice(price: string | null, age = 0) {
        setCachedPriceSnapshot({ fetchedAt: Date.now(), quotes: [
            { symbol: asset.symbol, name: asset.name, price, priceChange24h: null, updatedAt: Date.now() - age },
        ] });
    }

    async function overdue(userId: string) {
        const dueAt = new Date(Date.now() - 1000);
        const createdAt = new Date(dueAt.getTime() - LOAN_TIERS.SHORT.durationMs);
        return prisma.loan.create({ data: {
            userId, tier: "SHORT", originalPrincipal: "100", principal: "100", interestRate: "0.05",
            dueAt, createdAt, lastInterestCalcAt: createdAt,
        } });
    }

    assert.equal((await request("/api/v1/health")).status, 200);
    assert.equal((await request("/api/loans")).status, 401);

    await t.test("serializes competing borrows and refuses zero or negative net worth", async () => {
        const user = await account("10000");
        const empty = await request("/api/loans", user);
        assert.equal(empty.body.bank.maxBorrow, "30000");
        assert.deepEqual(empty.body.bank.active, []);
        assert.equal((await request("/api/loans", user, { amount: "30000.00000001", tier: "SHORT" })).status, 409);
        const concurrent = await Promise.all([
            request("/api/loans", user, { amount: "20000", tier: "SHORT" }),
            request("/api/loans", user, { amount: "20000", tier: "SHORT" }),
        ]);
        assert.deepEqual(concurrent.map((response) => response.status).sort(), [201, 409]);
        const portfolio = (await request("/api/v1/portfolio", user)).body.portfolio;
        assert.equal(portfolio.cashBalance, "30000");
        assert.ok(Number(portfolio.netWorth) <= 10000 && Number(portfolio.netWorth) > 9999.9);
        const max = await request("/api/loans", user, { amount: "max", tier: "DEGEN" });
        assert.equal(max.status, 201);
        assert.ok(Number(max.body.loan.principal) <= 10000 && Number(max.body.loan.principal) > 9999);
        assert.equal((await request("/api/loans", await account("0"), { amount: "1", tier: "DEGEN" })).status, 409);
        await prisma.wallet.update({ where: { userId: user }, data: { balance: "100" } });
        assert.equal((await request("/api/loans", user, { amount: "1", tier: "DEGEN" })).status, 409);
    });

    await t.test("values crypto and cash together without counting borrowed cash as net worth", async () => {
        setPrice("100");
        const user = await account("100", "2");
        assert.equal((await request("/api/loans", user)).body.bank.maxBorrow, "900");
        const borrowed = await request("/api/loans", user, { amount: "500", tier: "STANDARD" });
        assert.equal(borrowed.status, 201);
        const portfolio = (await request("/api/v1/portfolio", user)).body.portfolio;
        assert.equal(portfolio.cashBalance, "600");
        assert.equal(portfolio.holdingsValue, "200");
        assert.ok(Number(portfolio.netWorth) <= 300 && Number(portfolio.netWorth) > 299.9);
    });

    await t.test("accrues simple interest, pays interest first, and supports payoff", async () => {
        const user = await account("10000");
        const other = await account("10000");
        const borrowed = await request("/api/loans", user, { amount: "1200", tier: "STANDARD" });
        assert.equal(borrowed.status, 201);
        const id: string = borrowed.body.loan.id;
        const path = `/api/loans/${id}/repay`;
        assert.equal((await request(path, other, { amount: "1" })).status, 404);
        const day = LOAN_TIERS.SHORT.durationMs;
        const createdAt = new Date(Date.now() - day);
        const dueAt = new Date(createdAt.getTime() + 3 * day);
        const adjusted = await prisma.loan.update({ where: { id }, data: { createdAt, lastInterestCalcAt: createdAt, dueAt } });
        assert.equal(loanAmounts(adjusted, new Date(createdAt.getTime() + day)).interestDue.toFixed(), "48");
        assert.equal(loanAmounts(adjusted, new Date(dueAt.getTime() + day)).debt.toFixed(), "1344");
        const partial = await request(path, user, { amount: "20" });
        assert.equal(partial.body.loan.principal, "1200");
        assert.ok(Number(partial.body.loan.accruedInterest) >= 28 && Number(partial.body.loan.accruedInterest) < 28.01);
        const second = await request(path, user, { amount: "100" });
        assert.ok(Number(second.body.loan.principal) >= 1128 && Number(second.body.loan.principal) < 1128.01);
        const paid = await request(path, user, { amount: "max" });
        assert.equal(paid.body.loan.status, "REPAID");
        assert.equal(paid.body.loan.totalDue, "0");
        assert.equal((await request(path, user, { amount: "max" })).status, 409);
        const bank = (await request("/api/loans", user)).body.bank;
        assert.equal(bank.totalDebt, "0");
        assert.equal(bank.history[0].status, "REPAID");
    });

    await t.test("settles cash and the minimum necessary crypto exactly once", async () => {
        setPrice("100");
        const user = await account("20", "2");
        const loan = await overdue(user);
        const reads = await Promise.all([
            request("/api/v1/portfolio", user), request("/api/v1/auth/me", user), request("/api/loans", user),
        ]);
        assert.ok(reads.every(({ status }) => status === 200));
        const portfolio = reads[0].body.portfolio;
        assert.equal(portfolio.cashBalance, "0");
        assert.equal(portfolio.loanDebt, "0");
        assert.equal(portfolio.holdings[0].quantity, "1.15");
        assert.equal((await prisma.loan.findUniqueOrThrow({ where: { id: loan.id } })).status, "LIQUIDATED");
        assert.equal(await prisma.trade.count({ where: { userId: user } }), 1);
        const wallet = (await request("/api/v1/wallet", user)).body.wallet;
        assert.equal(wallet.latestLiquidation.id, loan.id);
        const ledger = (await request("/api/v1/wallet/transactions", user)).body.transactions;
        assert.deepEqual(ledger.map((entry: { type: string }) => entry.type), ["LOAN_LIQUIDATION", "TRADE_SELL"]);
    });

    await t.test("repay max uses available cash when it cannot cover the whole loan", async () => {
        const user = await account("100");
        const borrowed = await request("/api/loans", user, { amount: "100", tier: "DEGEN" });
        assert.equal(borrowed.status, 201);
        await prisma.wallet.update({ where: { userId: user }, data: { balance: "10" } });
        const repaid = await request(`/api/loans/${borrowed.body.loan.id}/repay`, user, { amount: "max" });
        assert.equal(repaid.status, 200);
        assert.equal(repaid.body.loan.status, "ACTIVE");
        assert.ok(Number(repaid.body.loan.principal) >= 90 && Number(repaid.body.loan.principal) < 90.01);
        assert.equal((await request("/api/loans", user)).body.bank.cashBalance, "0");
    });

    await t.test("waits for a current quote and writes off debt only after exhausting assets", async () => {
        const user = await account("10", "1");
        const loan = await overdue(user);
        setPrice("30", 360_000);
        const pending = (await request("/api/loans", user)).body.bank;
        assert.equal(pending.active[0].status, "ACTIVE");
        assert.equal(pending.cashBalance, "10");
        assert.ok(pending.borrowUnavailable);
        assert.equal((await request(`/api/loans/${loan.id}/repay`, user, { amount: "max" })).status, 503);
        assert.equal(await prisma.trade.count({ where: { userId: user } }), 0);
        setPrice("30");
        const resolved = (await request("/api/loans", user)).body.bank;
        assert.equal(resolved.totalDebt, "0");
        assert.equal(resolved.cashBalance, "0");
        assert.equal(resolved.history[0].status, "LIQUIDATED");
        assert.equal(resolved.history[0].totalDue, "65");
        assert.equal(await prisma.holding.count({ where: { userId: user } }), 0);
    });
});
