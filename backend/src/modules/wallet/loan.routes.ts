import { Router, type Request, type Response } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { LoanError } from "./loan.account";
import { borrow, getLoans, repay } from "./loan.service";
import { borrowSchema, repaySchema } from "./loan.validation";

const router = Router();
router.use(authenticate);

function loanHandler<T>(operation: (userId: string, req: Request) => Promise<T>, key: "bank" | "loan", status = 200) {
    return async (req: Request, res: Response) => {
        try {
            if (!req.user) throw new LoanError(401, "Authentication required.");
            const result = await operation(req.user.userId, req);
            return res.set("Cache-Control", "private, no-store").status(status).json({ success: true, [key]: result });
        } catch (error) {
            if (error instanceof LoanError) return res.status(error.status).json({ success: false, message: error.message });
            console.error("Bank loan request failed:", error);
            return res.status(500).json({ success: false, message: "Unable to complete the loan request." });
        }
    };
}

router.get("/", loanHandler(getLoans, "bank"));
router.post("/", loanHandler((userId, req) => {
    const input = borrowSchema.safeParse(req.body);
    if (!input.success) throw new LoanError(400, input.error.issues[0].message);
    return borrow(userId, input.data);
}, "loan", 201));
router.post("/:id/repay", loanHandler((userId, req) => {
    const input = repaySchema.safeParse(req.body);
    if (!input.success) throw new LoanError(400, input.error.issues[0].message);
    const id = req.params.id;
    if (typeof id !== "string") throw new LoanError(400, "Invalid loan ID.");
    return repay(userId, id, input.data.amount);
}, "loan"));

export default router;
