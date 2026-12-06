
import { randomBytes, createHash } from "crypto";

export function createEmailVerificationToken() {
    // Generate a cryptographically secure random token
    const token = randomBytes(32).toString("hex");

    // Hash the token before storing it in the database
    const tokenHash = createHash("sha256")
        .update(token)
        .digest("hex");

    // Token expires after 30 minutes
    const expiresAt = new Date(
        Date.now() + 30 * 60 * 1000
    );

    return {
        token,
        tokenHash,
        expiresAt,
    };
}
