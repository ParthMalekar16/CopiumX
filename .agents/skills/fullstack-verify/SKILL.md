---
name: fullstack-verify
description: Verify CopiumX after each set of repository changes, before handoff. Run frontend and backend checks, compare API contracts, exercise live UI-facing endpoints, run all configured tests, and report failures with fixes.
---

# Verify CopiumX

Run every section after each completed set of repository changes. Continue independent checks when one fails. Rerun affected checks after fixes.

## Lint, typecheck, and build

Run commands from the indicated package. Use `npm.cmd` in PowerShell if needed. Use installed package binaries.

| Package | Lint | Typecheck | Build |
| --- | --- | --- | --- |
| `frontend/` | `npm run lint` | `npm exec --no -- next typegen`, then `npm exec --no -- tsc --noEmit` | `npm run build` |
| `backend/` | Run the configured lint command when present | `npm run typecheck` | `npm run build` |

Check package scripts and configs for changes. Backend lint is currently unconfigured. Report it as missing. Run frontend type generation and build sequentially because both write Next.js artifacts.

## Compare API contracts

Inventory frontend fetch calls, wrappers, and consumer types. Resolve proxy paths through `frontend/next.config.ts` and API prefixes through `backend/src/app.ts`. Compare each call with its router, middleware, Zod schema, controller, and returned data. Check method, path, authentication and cookies, query and body fields, types and nullability, status codes, JSON envelopes, and client handling of failed requests and malformed responses. Cite both sides of a mismatch. Identify static UI values separately from API-backed data.

## Verify live behavior

Use local instances and an isolated local test database with disposable data for writes. Check API health first. Exercise UI-facing requests through the same origin or rewrite used by the browser, and compare HTTP status, JSON fields, and session behavior with the consuming code. For current auth flows, cover registration, valid and invalid login, session restoration, unauthenticated requests and logout. Keep cookies in a session and verify that `me` returns 401 after logout.

For API-backed views, compare returned values and rendered behavior for populated, empty, and failed requests. Check totals, numeric units, rounding, and currency or date formatting where applicable. Inspect static dashboard formatting separately. If services or test data are unavailable, report which scenarios could not run and what is needed. Clean up only the processes and disposable data started or created for the check.

## Run test suites

Inspect both packages, runner configs, and CI commands. Run every configured unit, integration, and E2E suite, including suites with separate setup commands. Report missing suites by category. Manual probes are reported under live verification.

## Report results

Use a brief Markdown table with `Check | Result | Evidence / fix`. Cover lint, typecheck, and build per package, API contracts, live behavior, and all test categories. Use **Pass** only for a completed check that meets expectations. Use **Fail** for problems, missing tools or suites, and blocked checks, with the cause and the smallest actionable fix or prerequisite. Include repository-relative `file:line` locations for source or configuration findings. Omit secrets and session tokens.
