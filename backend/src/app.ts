import express from "express";
import cors from "cors";
import helmet from "helmet";
import { prisma } from "./config/database";
import authRoutes, { otpRoutes } from "./modules/auth/auth.routes";
import cookieParser from "cookie-parser";
import walletRoutes from "./modules/wallet/wallet.routes";
import marketRoutes from "./modules/market/market.routes";
import tradeRoutes from "./modules/trade/trade.routes";
import portfolioRoutes from "./modules/portfolio/portfolio.routes";
import leaderboardRoutes from "./modules/portfolio/leaderboard.routes";
import loanRoutes from "./modules/wallet/loan.routes";
const app = express();

const trustedProxies = process.env.TRUSTED_PROXY_CIDRS?.split(",").map((entry) => entry.trim()).filter(Boolean);
if (trustedProxies?.length) app.set("trust proxy", trustedProxies);

app.use(helmet());

app.use(cors({
    origin: "http://localhost:3000",
    credentials: true
}));

app.use(express.json());
app.use(cookieParser());
app.use("/api/v1/auth", authRoutes);
app.use("/api/auth", otpRoutes);
app.use("/api/v1/wallet", walletRoutes);
app.use("/api/v1/market", marketRoutes);
app.use("/api/v1/trades", tradeRoutes);
app.use("/api/v1/portfolio", portfolioRoutes);
app.use("/api/v1/leaderboard", leaderboardRoutes);
app.use("/api/loans", loanRoutes);
// Health check endpoint
app.get("/api/v1/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "CopiumX API is running!",
        timestamp: new Date()
    });
});


app.get("/api/v1/db-test", async (req, res) => {
    try {
        const userCount = await prisma.user.count();

        res.status(200).json({
            success: true,
            message: "Database query successful!",
            totalUsers: userCount,
        });

    } catch (error) {
        console.error("Database query failed:", error);

        res.status(500).json({
            success: false,
            message: "Database query failed",
        });
    }
});


export default app;
