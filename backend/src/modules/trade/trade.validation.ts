
import { z } from "zod";

export const tradeSchema = z.object({
    symbol: z
        .string()
        .trim()
        .toUpperCase()
        .regex(/^[A-Z0-9]{2,10}$/, "Invalid asset symbol"),

    side: z.enum(["BUY", "SELL"]),

    quantity: z
        .string()
        .regex(
            /^(?=.*[1-9])\d{1,18}(\.\d{1,12})?$/,
            "Quantity must be positive, with up to 18 whole digits and 12 decimal places"
        ),
        idempotencyKey: z.string().uuid(),
});

export type TradeInput = z.infer<typeof tradeSchema>;
