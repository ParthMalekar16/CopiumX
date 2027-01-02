import { z } from "zod";

const amount = z.string().regex(/^(?=.*[1-9])\d{1,12}(\.\d{1,8})?$/, "Enter a positive USD amount with up to 8 decimal places.");

const paymentAmount = z.union([amount, z.literal("max")]);
export const borrowSchema = z.object({ amount: paymentAmount, tier: z.enum(["SHORT", "STANDARD", "DEGEN"]) });
export const repaySchema = z.object({ amount: paymentAmount });
