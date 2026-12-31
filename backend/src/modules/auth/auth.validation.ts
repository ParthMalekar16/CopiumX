import { z } from "zod";
export const emailSchema = z
    .string()
    .trim()
    .toLowerCase()
    .max(254, "Email address is too long")
    .email("Please enter a valid email address")
    .refine(
        (email) => {
            const domain = email.split("@")[1];

            const blockedDomains = [
                "example.com",
                "example.net",
                "example.org",
                "test.com",
                "localhost",
            ];

            return !blockedDomains.includes(domain);
        },
        {
            message: "Please use a real email address, not a placeholder email",
        }
    );
export const registerSchema = z.object({
    displayName: z.string().trim().min(1).max(121).optional(),
    username: z
        .string()
        .min(3, "Username must have at least 3 characters")
        .max(20, "Username cannot exceed 20 characters")
        .regex(
            /^[a-zA-Z0-9_]+$/,
            "Username can only contain letters, numbers and underscores"
        ),

    email: emailSchema,

    password: z
        .string()
        .min(8, "Password must have at least 8 characters")
        .max(72, "Password is too long"),
});

export type RegisterInput = z.infer<typeof registerSchema>;


export const loginSchema = z.object({
    email: emailSchema,

    password: z
        .string()
        .min(1, "Password is required")
        .max(72, "Password is too long"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const sendOtpSchema = z.object({ email: emailSchema });

export const verifyOtpSchema = sendOtpSchema.extend({
    otp: z.string().regex(/^\d{6}$/, "Enter the six-digit code."),
});

export const setPasswordSchema = verifyOtpSchema.extend({
    password: registerSchema.shape.password.refine(
        (password) => Buffer.byteLength(password, "utf8") <= 72,
        "Password cannot exceed 72 bytes",
    ),
});
