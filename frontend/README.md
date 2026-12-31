This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## Authentication

Email and password login is the default. Use `OTP_AUTH_ENABLED=false` in
`backend/.env` and `NEXT_PUBLIC_OTP_AUTH_ENABLED=false` in `frontend/.env.local`
to leave email code sign-in disabled. Both flags default to false when unset.
Disabled OTP routes return 404, and the email provider variables are optional.

To re-enable OTP, set both flags to `true`, restart the API, and restart Next.js
in development or rebuild the frontend in production.

With OTP sign-in disabled, previously verified accounts without a password can
use **Set up a password** on the login page. This uses a separate email code to
enroll a password and does not create a session. Email delivery must be available
for password setup. Existing email and password login needs no email provider.

Apply the committed Prisma migrations in `backend/` before starting the API. Set
`RESEND_API_KEY` and `OTP_FROM_EMAIL` (a sender on a Resend-verified domain) in
`backend/.env` to deliver sign-in codes. `OTP_SECRET` can be set to a separate
random secret for code hashing. Otherwise the API uses `JWT_SECRET`.

For local development without an email provider, set `NODE_ENV=development`
in the backend environment and leave both Resend variables unset. Codes then
appear in the backend console. Outside development, missing email configuration
returns an unavailable error. The frontend sends and verifies codes through
`/api/auth` and restores the existing session through `/api/v1/auth/me`.

When the API sits behind a trusted reverse proxy, set `TRUSTED_PROXY_CIDRS`
to the comma-separated IP addresses or CIDR ranges of the trusted proxies.
The proxy facing clients must replace incoming `X-Forwarded-For` values.
Without this setting, the API applies its per-IP send limit to the socket peer,
so users behind the same proxy share that limit.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
