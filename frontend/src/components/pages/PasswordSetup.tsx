"use client";

import { useState, type FormEvent } from "react";
import { ApiError, apiJson, isRecord, jsonPost } from "../../lib/api";

export default function PasswordSetup({ onBack, onComplete }: {
  onBack: () => void;
  onComplete: (email: string) => void;
}) {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const address = sentTo || email.trim().toLowerCase();
    const otp = String(form.get("otp") ?? "");
    const password = String(form.get("password") ?? "");
    if (sentTo && password !== form.get("confirm")) {
      setError("Passwords do not match.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const payload = sentTo ? { email: address, otp, password } : { email: address };
      const path = sentTo ? "complete" : "send-code";
      const result = await apiJson(`/api/v1/auth/password-setup/${path}`, jsonPost(payload));
      if (!isRecord(result) || result.success !== true) throw new Error("Invalid response");
      if (sentTo) onComplete(address);
      else setSentTo(address);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Couldn’t set up your password. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} onChange={() => setError("")} aria-busy={busy}>
      <h1>Set up a password</h1>
      <p>{sentTo ? `Enter the code sent to ${sentTo} and choose a password.`
        : "Use this if you previously signed in with an email code and don’t have a password."}</p>
      <fieldset disabled={busy}>
        {sentTo ? <>
          <label>Email code
            <div className="field">
              <input name="otp" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
            </div>
          </label>
          <label>New password
            <div className="field">
              <input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
            </div>
          </label>
          <label>Confirm password
            <div className="field">
              <input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} required />
            </div>
          </label>
        </> : (
          <label>Email address
            <div className="field">
              <input name="email" type="email" autoComplete="email" maxLength={254} value={email}
                onChange={(event) => setEmail(event.target.value)} required />
            </div>
          </label>
        )}
        {error && <span role="alert">{error}</span>}
        <button className="primary">{busy ? "Please wait…" : sentTo ? "Save password" : "Send setup code"}</button>
        <button type="button" onClick={onBack}>Back to log in</button>
        {sentTo && <button type="button" onClick={() => { setSentTo(""); setError(""); }}>Change email or request a new code</button>}
      </fieldset>
    </form>
  );
}
