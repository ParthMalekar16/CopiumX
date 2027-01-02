
import "dotenv/config";

import app from "./app";
import { prisma } from "./config/database";
import { startLoanLiquidationJob } from "./modules/wallet/loan.liquidation";

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // Establish database connection
        await prisma.$connect();

        console.log("Connected to PostgreSQL through Prisma!");

        // Start Express server only after DB connection
        const server = app.listen(PORT);
        server.once("listening", () => {
            console.log(`CopiumX API running on port ${PORT}`);
            server.once("close", startLoanLiquidationJob());
        });
        server.once("error", (error) => {
            console.error("Failed to start CopiumX API:", error.message);
            process.exit(1);
        });

    } catch (error) {
        console.error("Failed to connect to database:", error);
        process.exit(1);
    }
}

startServer();
