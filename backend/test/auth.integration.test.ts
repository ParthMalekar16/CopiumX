import assert from "node:assert/strict";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { test } from "node:test";

test("password authentication with OTP sign-in disabled", async (t) => {
    const testDatabaseUrl = process.env.AUTH_TEST_DATABASE_URL;
    assert.ok(testDatabaseUrl, "Set AUTH_TEST_DATABASE_URL to a disposable database with migrations applied");
    process.env.DATABASE_URL = testDatabaseUrl;
    process.env.JWT_SECRET = randomUUID();
    process.env.OTP_AUTH_ENABLED = "false";
    process.env.NODE_ENV = "development";
    process.env.RESEND_API_KEY = "";
    process.env.OTP_FROM_EMAIL = "";

    const { default: app } = await import("../src/app");
    const { prisma } = await import("../src/config/database");
    const { issueOtp } = await import("../src/modules/auth/auth.otp");
    const server = app.listen(0, "127.0.0.1");
    t.after(async () => {
        try {
            await new Promise<void>((resolve, reject) => {
                server.close((error) => error ? reject(error) : resolve());
            });
        } finally {
            await prisma.$disconnect();
        }
    });
    await once(server, "listening");
    const address = server.address();
    assert.ok(address && typeof address === "object");
    const origin = `http://127.0.0.1:${address.port}`;
    const suffix = randomUUID().slice(0, 8);
    const passwordEmail = `password-${suffix}@copiumx.invalid`;
    const otpEmail = `otp-${suffix}@copiumx.invalid`;
    const password = " Test password 123 ";

    async function request(path: string, payload?: object, cookie?: string) {
        return fetch(origin + path, {
            method: payload ? "POST" : "GET",
            headers: {
                ...(payload && { "Content-Type": "application/json" }),
                ...(cookie && { Cookie: cookie }),
            },
            body: payload ? JSON.stringify(payload) : undefined,
        });
    }
    function sessionCookie(response: Response) {
        const header = response.headers.get("set-cookie");
        assert.ok(header);
        assert.match(header, /HttpOnly/i);
        return header.split(";")[0];
    }

    try {
        await t.test("signup, logout, and login with the same password and normalized email", async () => {
            const signup = await request("/api/v1/auth/register", {
                email: ` ${passwordEmail.toUpperCase()} `,
                username: `password_${suffix}`,
                password,
            });
            assert.equal(signup.status, 201);
            const signupCookie = sessionCookie(signup);
            assert.equal((await request("/api/v1/auth/me", undefined, signupCookie)).status, 200);
            const logout = await request("/api/v1/auth/logout", {}, signupCookie);
            assert.equal(logout.status, 200);
            const clearedCookie = logout.headers.get("set-cookie");
            assert.match(clearedCookie ?? "", /^accessToken=;/);
            assert.equal((await request("/api/v1/auth/me", undefined, clearedCookie?.split(";")[0])).status, 401);

            const wrong = await request("/api/v1/auth/login", { email: passwordEmail, password: password.trim() });
            assert.equal(wrong.status, 401);
            const login = await request("/api/v1/auth/login", { email: ` ${passwordEmail.toUpperCase()} `, password });
            assert.equal(login.status, 200);
            assert.equal((await request("/api/v1/auth/me", undefined, sessionCookie(login))).status, 200);
        });

        await t.test("a verified passwordless account can enroll once with an email setup code", async (subtest) => {
            await prisma.user.create({ data: { email: otpEmail, username: `otp_${suffix}`, emailVerified: true } });
            const messages: string[] = [];
            subtest.mock.method(console, "info", (message: string) => messages.push(message));
            assert.equal((await request("/api/v1/auth/login", { email: otpEmail, password })).status, 401);
            for (const prefix of ["/api/auth", "/api/v1/auth"]) {
                assert.equal((await request(`${prefix}/send-otp`, { email: otpEmail })).status, 404);
                assert.equal((await request(`${prefix}/verify-otp`, { email: otpEmail, otp: "123456" })).status, 404);
            }
            await issueOtp(otpEmail);
            const loginCode = messages.at(-1)?.match(/\d{6}$/)?.[0];
            assert.ok(loginCode);
            const completePath = "/api/v1/auth/password-setup/complete";
            assert.equal((await request(completePath, { email: otpEmail, otp: loginCode, password })).status, 400);
            const sendPath = "/api/v1/auth/password-setup/send-code";
            assert.equal((await request(sendPath, { email: otpEmail })).status, 200);
            assert.equal((await request(sendPath, { email: otpEmail })).status, 429);
            const setupCode = messages.at(-1)?.match(/\d{6}$/)?.[0];
            assert.ok(setupCode);
            assert.equal((await request(completePath, {
                email: otpEmail, otp: setupCode === "000000" ? "000001" : "000000", password,
            })).status, 400);
            const setup = await request(completePath, { email: otpEmail, otp: setupCode, password });
            assert.equal(setup.status, 200);
            assert.equal(setup.headers.get("set-cookie"), null);
            assert.equal((await request(completePath, { email: otpEmail, otp: setupCode, password })).status, 400);
            assert.equal((await request("/api/v1/auth/login", { email: otpEmail, password })).status, 200);

            assert.equal((await request(sendPath, { email: passwordEmail })).status, 200);
            const existingPasswordCode = messages.at(-1)?.match(/\d{6}$/)?.[0];
            assert.ok(existingPasswordCode);
            assert.equal((await request(completePath, {
                email: passwordEmail, otp: existingPasswordCode, password: "replacement password",
            })).status, 400);
            assert.equal((await request("/api/v1/auth/login", { email: passwordEmail, password })).status, 200);
        });
    } finally {
        const emails = [passwordEmail, otpEmail];
        await prisma.$transaction([
            prisma.emailOtp.deleteMany({ where: { email: { in: [otpEmail, `password-setup:${otpEmail}`, `password-setup:${passwordEmail}`] } } }),
            prisma.ledgerEntry.deleteMany({ where: { wallet: { user: { email: { in: emails } } } } }),
            prisma.wallet.deleteMany({ where: { user: { email: { in: emails } } } }),
            prisma.user.deleteMany({ where: { email: { in: emails } } }),
        ]);
    }
});
