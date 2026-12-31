import { createHmac, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import bcrypt from "bcrypt";
import { prisma } from "../../config/database";
import type { Prisma } from "../../generated/prisma/client";
import { initialWallet } from "./auth.service";

export const resendAfterSeconds = 60;
const expiryMinutes = 5;
const maxAttempts = 5;

export class OtpError extends Error {
    constructor(readonly status: number, message: string, readonly retryAfter?: number) {
        super(message);
    }
}

type ChallengePurpose = "login" | "password-setup";

function challengeKey(email: string, purpose: ChallengePurpose) {
    return purpose === "login" ? email : `password-setup:${email}`;
}

function hashCode(key: string, otp: string) {
    const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
    if (!secret) throw new Error("OTP signing secret is missing");
    return createHmac("sha256", secret)
        .update("copiumx-email-otp\0").update(key).update("\0").update(otp)
        .digest("hex");
}

async function deliverCode(email: string, otp: string, purpose: ChallengePurpose) {
    const apiKey = process.env.RESEND_API_KEY;
    const from = process.env.OTP_FROM_EMAIL;
    if (!apiKey && !from && process.env.NODE_ENV === "development") {
        console.info(`[dev] CopiumX email OTP for ${email} (${purpose}): ${otp}`);
        return;
    }
    if (!apiKey || !from) {
        throw new OtpError(503, "Email delivery is unavailable. Please try again later.");
    }
    const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
            from, to: [email], subject: purpose === "login" ? "Your CopiumX sign-in code" : "Your CopiumX password setup code",
            text: `Your CopiumX ${purpose === "login" ? "sign-in" : "password setup"} code is ${otp}. It expires in ${expiryMinutes} minutes. If you did not request it, you can ignore this email.`,
        }),
        signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Email provider returned HTTP ${response.status}`);
}

export async function issueOtp(email: string, purpose: ChallengePurpose = "login") {
    const otp = randomInt(1_000_000).toString().padStart(6, "0");
    const key = challengeKey(email, purpose);
    const codeHash = hashCode(key, otp);
    const now = new Date();
    const resendAt = new Date(now.getTime() + resendAfterSeconds * 1000);
    const data = { codeHash, resendAt, expiresAt: new Date(now.getTime() + expiryMinutes * 60_000), attempts: 0 };

    await prisma.emailOtp.deleteMany({ where: { expiresAt: { lte: now }, resendAt: { lte: now } } });
    await prisma.$transaction(async (tx) => {
        const inserted = await tx.emailOtp.createMany({ data: { email: key, ...data }, skipDuplicates: true });
        if (inserted.count) return;
        const updated = await tx.emailOtp.updateMany({
            where: { email: key, resendAt: { lte: now } },
            data,
        });
        if (updated.count) return;
        const row = await tx.emailOtp.findUniqueOrThrow({ where: { email: key }, select: { resendAt: true } });
        const seconds = Math.max(1, Math.ceil((row.resendAt.getTime() - Date.now()) / 1000));
        throw new OtpError(429, `Please wait ${seconds} seconds before requesting another code.`, seconds);
    });

    try {
        await deliverCode(email, otp, purpose);
    } catch (error) {
        await prisma.emailOtp.updateMany({
            where: { email: key, codeHash, resendAt },
            data: { codeHash: null },
        });
        if (error instanceof OtpError) throw error;
        console.error("OTP delivery failed:", error instanceof Error ? error.message : "Unknown error");
        throw new OtpError(503, "Couldn’t send the code. Please try again shortly.");
    }
}

async function redeemChallenge<T>(key: string, otp: string, useCode: (tx: Prisma.TransactionClient) => Promise<T>) {
    const candidate = Buffer.from(hashCode(key, otp), "hex");
    const result = await prisma.$transaction(async (tx) => {
        // Serialize verification and resends for this challenge.
        const where = { email: key };
        await tx.$queryRaw`SELECT 1 FROM "EmailOtp" WHERE "email" = ${key} FOR UPDATE`;
        const row = await tx.emailOtp.findUnique({ where });
        if (!row?.codeHash || row.expiresAt.getTime() <= Date.now()) {
            if (row?.codeHash) await tx.emailOtp.update({ where, data: { codeHash: null } });
            return { error: new OtpError(400, "This code is no longer valid. Request a new code.") };
        }
        if (!timingSafeEqual(candidate, Buffer.from(row.codeHash, "hex"))) {
            const attempts = row.attempts + 1;
            const exhausted = attempts >= maxAttempts;
            await tx.emailOtp.update({
                where,
                data: { attempts, ...(exhausted && { codeHash: null }) },
            });
            return { error: new OtpError(400, exhausted
                ? "Too many incorrect attempts. Request a new code."
                : "That code is incorrect. Try again.") };
        }

        const value = await useCode(tx);
        await tx.emailOtp.update({ where, data: { codeHash: null } });
        return { value };
    });
    if (result.error) throw result.error;
    return result.value;
}

export function redeemOtp(email: string, otp: string) {
    return redeemChallenge(challengeKey(email, "login"), otp, async (tx) => {
        const user = await tx.user.upsert({
            where: { email },
            update: {},
            create: {
                email, username: `cx${randomUUID().replaceAll("-", "").slice(0, 18)}`,
                emailVerified: true, wallet: initialWallet,
            },
            select: { id: true, username: true, email: true, displayName: true, createdAt: true },
        });
        // Claiming an unverified address revokes any password enrolled without proof of email.
        await tx.user.updateMany({
            where: { id: user.id, emailVerified: false },
            data: { passwordHash: null, emailVerified: true, emailVerificationTokenHash: null, emailVerificationExpiresAt: null },
        });
        return user;
    });
}

export async function setPasswordWithCode(email: string, otp: string, password: string) {
    const updated = await redeemChallenge(challengeKey(email, "password-setup"), otp, async (tx) => {
        const passwordHash = await bcrypt.hash(password, 12);
        const result = await tx.user.updateMany({
            where: { email, emailVerified: true, passwordHash: null },
            data: { passwordHash },
        });
        return result.count === 1;
    });
    if (!updated) throw new OtpError(400, "Password setup is only available for existing accounts without a password.");
}
