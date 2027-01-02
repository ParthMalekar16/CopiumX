# CopiumX

**Buy high. Sell low. Cope harder.**

CopiumX is a crypto paper trading simulator. Start with **$10,000 in virtual cash**, trade at market prices, and find out whether that one candle really was a signal. The prices are real. The money is imaginary. The urge to check your portfolio every five minutes is on you.

[Play CopiumX](https://copium-x.vercel.app)

## What you can do

- **Trade crypto** with virtual dollars, explore market prices, and watch candlestick charts.
- **Track your portfolio** across cash and holdings, with a wallet and activity history to remind you exactly when you bought the dip.
- **Climb the global leaderboard.** Make at least one trade to qualify. Rankings use portfolio returns, and the top three get a podium. Negative returns count too.
- **Visit the bank.** Borrow against your net worth on 24-hour, 72-hour, or seven-day terms. Repay early if you like. Miss the deadline and the bank can liquidate your holdings. It has fewer feelings about your bags than you do.

## Run it locally

You’ll need Node.js, npm, and a PostgreSQL database. The frontend and backend are separate npm packages.

### Backend

Create `backend/.env` with your database connection and a locally generated JWT secret. The values below are placeholders.

```dotenv
DATABASE_URL=postgresql://USER:PASSWORD@localhost:5432/copiumx
JWT_SECRET=replace_with_a_long_random_secret
```

From the repository root, run:

```sh
cd backend
npm ci
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
npm run dev
```

The API runs at `http://localhost:5000`. Check that it’s up at `/api/v1/health`.

### Frontend

In a second terminal, from the repository root, run:

```sh
cd frontend
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000) and create a local account. Accounts, portfolios, and trade history live in the database used by the backend you’re connected to.

## Stack and deployment

| Package | Stack | Hosted on |
| --- | --- | --- |
| [`frontend/`](frontend/) | Next.js App Router, React, TypeScript, Tailwind CSS, Lightweight Charts | Vercel |
| [`backend/`](backend/) | Express, TypeScript, Prisma, PostgreSQL, Decimal.js | Render |

On Vercel, select `frontend` as the root directory and use the Next.js preset. Set `API_ORIGIN` in the deployment environment to the public HTTPS origin of your Render API, without a trailing slash. The frontend uses it to forward same-origin API requests, including session checks.

On Render, select `backend` as the root directory. Set `DATABASE_URL`, `JWT_SECRET`, and `NODE_ENV=production`, and apply the committed Prisma migrations to the production database before starting the new release.

```sh
# Render build command
npm ci --include=dev && npx prisma generate --config prisma7.config.ts && npm run build

# Render start command
npm start
```
