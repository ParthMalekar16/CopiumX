import { Router, type RequestHandler } from "express";
import {
    registerController,
    loginController,
    getMeController,
    logoutController,
    sendOtpController,
    verifyOtpController,
} from "./auth.controller";

import { authenticate } from "../../middleware/auth.middleware";

const router = Router();
export const otpRoutes = Router();

const requireOtpEnabled: RequestHandler = (_req, res, next) => {
    if (process.env.OTP_AUTH_ENABLED !== "true") {
        res.status(404).json({ success: false, message: "Email code sign-in is disabled." });
        return;
    }
    next();
};

otpRoutes.post("/send-otp", requireOtpEnabled, sendOtpController);
otpRoutes.post("/verify-otp", requireOtpEnabled, verifyOtpController);
router.use(otpRoutes);

// POST /register
router.post("/register", registerController);
router.post("/login", loginController);
router.get("/me", authenticate, getMeController);
router.post("/logout", logoutController);

export default router;
