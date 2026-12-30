# Repository Guidelines

## Project Structure

CopiumX has two independent npm packages.

- `backend/src/server.ts` connects to PostgreSQL before starting Express. Register routes in `backend/src/app.ts`. Keep feature logic in `backend/src/modules/` under `auth`, `market`, `portfolio`, `trade`, or `wallet`.
- `backend/prisma/` contains the schema, migrations, and seed script. Regenerate the client after schema changes. Avoid editing `backend/src/generated/prisma/` directly.
- `frontend/src/app/` defines the typed Next.js App Router routes. `/`, `/charts`, `/markets`, `/wallet`, and `/activity` are dashboard pages. `/login` handles sign-in, and unmatched paths redirect to `/`.
- Put reusable page components in `frontend/src/components/pages/`, shared UI in `frontend/src/components/`, and static assets in `frontend/public/`.

## Frontend Conventions

- Keep shared dashboard state in `frontend/src/layouts/AppLayout.tsx` and route definitions in `frontend/src/layouts/routes.ts`. Use Next.js links in the sidebar and keep it mounted across route changes.
- `frontend/src/layouts/AuthGate.tsx` restores the session through `/api/v1/auth/me` using the backend's HttpOnly cookie. Keep the loading state visible while the check runs. Let users retry temporary failures on the current route. Redirect to `/login` when the session is rejected or the user logs out.
- Keep global styles in `frontend/src/app/globals.css` and shared dashboard styles in `frontend/src/components/Dashboard/dashboard.css`.
- Both Buy input modes submit a decimal quantity string to the trade API. The fiat estimate uses the current quote and rounds the quantity down to the API's 12-decimal limit. The server determines the final execution price.

## Setup and Development

Run `npm ci` separately in `backend/` and `frontend/`. Configure `DATABASE_URL` and `JWT_SECRET` in `backend/.env`. Keep secrets out of Git.

From `backend/`, apply committed migrations to your local PostgreSQL database and generate the client.

```sh
npx prisma migrate deploy --config prisma7.config.ts
npx prisma generate --config prisma7.config.ts
```

Run `npm run dev` in each package in separate terminals. The API defaults to port 5000. Use `http://localhost:3000` for the frontend to match the API’s CORS configuration.

In either package, `npm run build` creates a production build and `npm start` runs it.

## Coding Style and Naming

Use TypeScript, double quotes, and semicolons. Follow nearby indentation, typically four spaces in the API and two in the frontend. Use camelCase for functions and PascalCase for React components. Separate backend responsibilities by filename, such as `trade.routes.ts`, `trade.controller.ts`, and `trade.service.ts`.

Before editing frontend code, follow `frontend/AGENTS.md` and read the relevant guide in `frontend/node_modules/next/dist/docs/`.

## Testing Guidelines

After each completed set of changes, run the [fullstack-verify skill](.agents/skills/fullstack-verify/SKILL.md) before handoff. Include its Pass/Fail table with any fixes or missing prerequisites.

## Commits and Pull Requests

History mixes plain summaries with scoped messages such as `feat(trading): add paginated trade history`. Prefer a short, imperative summary with a scope when helpful.

Describe the change, link related issues, and list checks performed. Include screenshots for UI changes and flag any required migrations or configuration changes.
