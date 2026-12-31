"use client";

import { useState, type FormEvent } from "react";
import Landscape from "../../app/landscape";
import { AuthLoading, AuthUnavailable, readAccount, useLoginSession } from "../../layouts/AuthGate";
import { AuthIcon } from "../../layouts/AuthIcon";
import { ApiError, apiJson, jsonPost } from "../../lib/api";
import PasswordSetup from "./PasswordSetup";

function Password({ signup, confirm = false }: { signup: boolean; confirm?: boolean }) {
  const [shown, setShown] = useState(false);
  const id = confirm ? "confirm" : "password";
  const label = confirm ? "Confirm password" : "Password";
  const placeholder = confirm ? "Repeat your password" : signup ? "At least 8 characters" : "Enter your password";

  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="field">
        <AuthIcon name="lock" />
        <input id={id} name={id} type={shown ? "text" : "password"} required
          autoComplete={signup ? "new-password" : "current-password"}
          minLength={signup ? 8 : 1} maxLength={72} placeholder={placeholder} />
        <button type="button" aria-label={`${shown ? "Hide" : "Show"} ${confirm ? "confirmed " : ""}password`}
          onClick={() => setShown(!shown)}>
          <AuthIcon name="eye" slash={shown} />
        </button>
      </div>
    </div>
  );
}

export default function LoginPassword() {
  const { status, dark, themeControl, sessionMessage, completeLogin, retrySession } = useLoginSession();
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [settingPassword, setSettingPassword] = useState(false);
  const [setupEmail, setSetupEmail] = useState("");

  function switchMode(next: boolean) {
    setSignup(next);
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    const email = value("email").trim();
    const password = value("password");
    const first = value("first").trim();
    const last = value("last").trim();

    if (signup && (!first || !last)) return setError("Enter your first and last name.");
    if (signup && password !== value("confirm")) return setError("Passwords do not match.");

    setBusy(true);
    setError("");
    try {
      const payload = signup ? {
        email,
        password,
        displayName: `${first} ${last}`,
        username: "cx" + Array.from(crypto.getRandomValues(new Uint8Array(9)), (byte) => byte.toString(16).padStart(2, "0")).join(""),
      } : { email, password };
      const response = await apiJson(`/api/v1/auth/${signup ? "register" : "login"}`, jsonPost(payload));
      completeLogin(readAccount(response, "data"));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Couldn’t complete authentication. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (status === "checking" || status === "authenticated") return <AuthLoading dark={dark} />;
  if (status === "unavailable") return <AuthUnavailable dark={dark} retrySession={retrySession} />;

  return (
    <main className={dark ? "dark" : ""}>
      <Landscape />
      <header>
        <div className="brand">CopiumX</div>
        {themeControl}
      </header>
      {settingPassword ? <PasswordSetup
        onBack={() => setSettingPassword(false)}
        onComplete={(email) => {
          setSetupEmail(email);
          setSettingPassword(false);
        }}
      /> : <form onSubmit={submit} onChange={() => setError("")} aria-busy={busy}>
        <h1>{signup ? "Create account" : "Welcome back"}</h1>
        <p>{signup ? "Sign up for your CopiumX account." : "Log in to your CopiumX account."}</p>
        <fieldset disabled={busy}>
          <div className="tabs">
            <button type="button" aria-pressed={!signup} onClick={() => switchMode(false)}>Log in</button>
            <button type="button" aria-pressed={signup} onClick={() => switchMode(true)}>Sign up</button>
          </div>
          {signup && <div className="names">
            <label>First name<input name="first" autoComplete="given-name" placeholder="First name" maxLength={60} required /></label>
            <label>Last name<input name="last" autoComplete="family-name" placeholder="Last name" maxLength={60} required /></label>
          </div>}
          <div>
            <label htmlFor="email">Email address</label>
            <div className="field">
              <AuthIcon name="mail" />
              <input id="email" name="email" autoComplete="email" type="email" placeholder="you@example.com" maxLength={254}
                defaultValue={setupEmail} required />
            </div>
          </div>
          <Password key={String(signup)} signup={signup} />
          {signup && <Password signup confirm />}
          {(error || sessionMessage) && <span role="alert">{error || sessionMessage}</span>}
          {setupEmail && <p role="status">Password saved. You can now log in.</p>}
          <button className="primary">
            {busy ? "Please wait…" : signup ? "Create account" : "Log in"}
            <AuthIcon name="arrow" />
          </button>
          {!signup && <button type="button" onClick={() => { setError(""); setSetupEmail(""); setSettingPassword(true); }}>
            Set up a password
          </button>}
        </fieldset>
      </form>}
    </main>
  );
}
