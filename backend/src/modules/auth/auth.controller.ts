import { Request, Response } from "express";
import { registerSchema } from "./auth.validation";
import { registerUser } from "./auth.service";
import { loginSchema } from "./auth.validation";
import { loginUser } from "./auth.service";
import { prisma } from "../../config/database";     

import { generateAccessToken } from "../../utils/token";
import { issueOtp, OtpError, redeemOtp, resendAfterSeconds, setPasswordWithCode } from "./auth.otp";
import { sendOtpSchema, setPasswordSchema, verifyOtpSchema } from "./auth.validation";
import { settleLoansOnRead } from "../wallet/loan.liquidation";

const sendWindowMs = 10 * 60_000;
const sendCounts = new Map<string, number>();
let sendWindowEnd = 0;

function otpFailure(res: Response, error: unknown) {
    if (error instanceof OtpError) {
        if (error.retryAfter !== undefined) res.set("Retry-After", String(error.retryAfter));
        return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error("OTP request failed:", error instanceof Error ? error.name : "Unknown error");
    return res.status(500).json({ success: false, message: "Couldn’t complete authentication. Please try again." });
}

async function sendEmailChallenge(req: Request, res: Response, purpose: "login" | "password-setup") {
    const input = sendOtpSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false, message: input.error.issues[0].message });
    try {
        const now = Date.now();
        if (now >= sendWindowEnd) {
            sendCounts.clear();
            sendWindowEnd = now + sendWindowMs;
        }
        const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
        const count = sendCounts.get(ip) ?? 0;
        if (count >= 10 || (!count && sendCounts.size >= 10_000)) {
            throw new OtpError(429, "Too many code requests. Try again later.", Math.ceil((sendWindowEnd - now) / 1000));
        }
        sendCounts.set(ip, count + 1);
        await issueOtp(input.data.email, purpose);
        return res.json({ success: true, resendAfterSeconds });
    } catch (error) {
        return otpFailure(res, error);
    }
}

export function sendOtpController(req: Request, res: Response) {
    return sendEmailChallenge(req, res, "login");
}

export function sendPasswordSetupController(req: Request, res: Response) {
    return sendEmailChallenge(req, res, "password-setup");
}

export async function setPasswordController(req: Request, res: Response) {
    const input = setPasswordSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false, message: input.error.issues[0].message });
    try {
        await setPasswordWithCode(input.data.email, input.data.otp, input.data.password);
        return res.json({ success: true });
    } catch (error) {
        return otpFailure(res, error);
    }
}

export async function verifyOtpController(req: Request, res: Response) {
    const input = verifyOtpSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ success: false, message: input.error.issues[0].message });
    try {
        if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not defined");
        const user = await redeemOtp(input.data.email, input.data.otp);
        setSessionCookie(res, generateAccessToken(user.id));
        return res.json({ success: true, data: user });
    } catch (error) {
        return otpFailure(res, error);
    }
}

function setSessionCookie(res: Response, accessToken: string) {
    res.cookie("accessToken", accessToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 15 * 60 * 1000,
        path: "/",
    });
}

export async function registerController(
    req: Request,
    res: Response
) {
    try {
        // 1. Validate incoming request data
        const validation = registerSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message,
                })),
            });
        }

        // 2. Register the user
        if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is not defined");
        const user = await registerUser(validation.data);
        setSessionCookie(res, generateAccessToken(user.id));

        // 3. Return successful response
        return res.status(201).json({
            success: true,
            message: "Account created successfully!",
            data: user,
        });

    } catch (error) {
        console.error("Registration error:", error);

        if (
            error instanceof Error &&
            (
                error.message === "Username is already taken" ||
                error.message === "Email is already registered"
            )
        ) {
            return res.status(409).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}


export async function loginController(
    req: Request,
    res: Response
) {
    try {
        // 1. Validate login credentials
        const validation = loginSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Validation failed",
                errors: validation.error.issues.map((issue) => ({
                    field: issue.path.join("."),
                    message: issue.message,
                })),
            });
        }

        // 2. Authenticate user
        const { accessToken, user } = await loginUser(validation.data);
        await settleLoansOnRead(user.id);

        // 3. Store JWT in HTTP-only cookie
        setSessionCookie(res, accessToken);

        // 4. Return user information
        return res.status(200).json({
            success: true,
            message: "Login successful!",
            data: user,
        });

    } catch (error) {
        console.error("Login error:", error);

        if (
            error instanceof Error &&
            error.message === "Invalid email or password"
        ) {
            return res.status(401).json({
                success: false,
                message: error.message,
            });
        }

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}


export async function getMeController(
    req: Request,
    res: Response
) {
    try {
        // Get the authenticated user's ID
        const userId = req.user?.userId;

        if (!userId) {
            return res.status(401).json({
                success: false,
                message: "Authentication required",
            });
        }

        // Find the user in PostgreSQL
        const user = await prisma.user.findUnique({
            where: {
                id: userId,
            },
            select: {
                id: true,
                username: true,
                email: true,
                displayName: true,
                createdAt: true,
            },
        });

        // Check whether the user exists
        if (!user) {
            return res.status(401).json({
                success: false,
                message: "User not found",
            });
        }

        await settleLoansOnRead(userId);
        // Return the user's profile
        return res.status(200).json({
            success: true,
            user,
        });

    } catch (error) {
        console.error("Get profile error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error",
        });
    }
}


export function logoutController(
    req: Request,
    res: Response
) {
    res.clearCookie("accessToken", {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
    });

    return res.status(200).json({
        success: true,
        message: "Logged out successfully",
    });
}
