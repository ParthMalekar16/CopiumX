"use client";

import { useEffect, useState, type FormEvent } from "react";
import Landscape from "../../app/landscape";
import { AuthIcon } from "../../layouts/AuthIcon";
import { AuthLoading, AuthUnavailable, readAccount, useLoginSession } from "../../layouts/AuthGate";
import { ApiError, apiJson, isRecord, jsonPost } from "../../lib/api";

export default function LoginOtp() {
  const { status, dark, themeControl, sessionMessage, completeLogin, retrySession } = useLoginSession();
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [pending, setPending] = useState<"send" | "verify" | null>(null);
  const [error, setError] = useState("");
  const [resendAt, setResendAt] = useState(0);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!resendAt) return;
    const interval = window.setInterval(() => {
      const remaining = Math.max(0, Math.ceil((resendAt - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) window.clearInterval(interval);
    }, 250);
    return () => window.clearInterval(interval);
  }, [resendAt]);

  function startCountdown(duration: number) {
    setSeconds(duration);
    setResendAt(Date.now() + duration * 1000);
  }

  async function sendCode() {
    const address = sentTo ?? email.trim().toLowerCase();
    setPending("send");
    setError("");
    try {
      const result = await apiJson("/api/auth/send-otp", jsonPost({ email: address }));
      if (!isRecord(result) || result.success !== true || typeof result.resendAfterSeconds !== "number"
        || !Number.isInteger(result.resendAfterSeconds) || result.resendAfterSeconds < 1) {
        throw new Error("The server returned an invalid code response.");
      }
      setSentTo(address);
      setOtp("");
      startCountdown(result.resendAfterSeconds);
    } catch (failure) {
      if (failure instanceof ApiError && failure.retryAfterSeconds) startCountdown(failure.retryAfterSeconds);
      setError(failure instanceof ApiError ? failure.message : "Couldn’t send the code. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!sentTo) {
      if (!seconds) await sendCode();
      return;
    }
    setPending("verify");
    setError("");
    try {
      const response = await apiJson("/api/auth/verify-otp", jsonPost({ email: sentTo, otp }));
      completeLogin(readAccount(response, "data"));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Couldn’t verify the code. Please try again.");
    } finally {
      setPending(null);
    }
  }

  if (status === "checking" || status === "authenticated") return <AuthLoading dark={dark} />;
  if (status === "unavailable") return <AuthUnavailable dark={dark} retrySession={retrySession} />;

  return <main className={dark ? "dark" : ""}>
    <Landscape />
    <header>
      <div className="brand">CopiumX</div>
      {themeControl}
    </header>
    <form onSubmit={submit} aria-busy={pending !== null}>
      <h1>{sentTo ? "Check your email" : "Welcome to CopiumX"}</h1>
      <p>{sentTo ? <>Enter the code sent to <strong>{sentTo}</strong>.</> : "Enter your email to log in or create an account."}</p>
      <fieldset disabled={pending !== null}>
        {sentTo ? (
          <div>
            <label htmlFor="otp">Six-digit code</label>
            <div className="field">
              <input id="otp" name="otp" inputMode="numeric" autoComplete="one-time-code" required
                value={otp} pattern="[0-9]{6}" placeholder="000000"
                onChange={(event) => {
                  setOtp(event.target.value.replace(/\D/g, "").slice(0, 6));
                  setError("");
                }}
                onPaste={(event) => {
                  event.preventDefault();
                  setOtp(event.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6));
                  setError("");
                }} />
            </div>
          </div>
        ) : (
          <div>
            <label htmlFor="email">Email address</label>
            <div className="field">
              <AuthIcon name="mail" />
              <input id="email" name="email" type="email" autoComplete="email" required maxLength={254}
                placeholder="you@example.com" value={email}
                onChange={(event) => { setEmail(event.target.value); setError(""); }} />
            </div>
          </div>
        )}
        {(error || (!sentTo && sessionMessage)) && <span role="alert">{error || sessionMessage}</span>}
        <button className="primary" disabled={sentTo ? otp.length !== 6 : seconds > 0}>
          {pending === "send" && !sentTo ? "Sending code…" : pending === "verify" ? "Verifying code…" :
            sentTo ? "Verify code" : seconds ? `Try again in ${seconds}s` : "Send code"}
          <AuthIcon name="arrow" />
        </button>
        {sentTo && <div className="tabs">
          <button type="button" disabled={seconds > 0} onClick={() => void sendCode()}>
            {pending === "send" ? "Sending code…" : seconds ? `Resend in ${seconds}s` : "Resend code"}
          </button>
          <button type="button" onClick={() => {
            setSentTo(null);
            setOtp("");
            setError("");
            setSeconds(0);
            setResendAt(0);
          }}>Change email</button>
        </div>}
      </fieldset>
    </form>
  </main>;
}
