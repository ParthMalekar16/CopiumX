"use client";

import { useCallback, useEffect, useSyncExternalStore, useState, type FormEvent, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import { AppLayout } from "./AppLayout";
import { routes } from "./routes";
import { ApiError, apiJson, isRecord, jsonPost } from "../lib/api";
import Landscape from "../app/landscape";

const icons = {
  mail: "M3 5h18v14H3z M3 6l9 7 9-7",
  lock: "M5 10h14v11H5z M8 10V7a4 4 0 0 1 8 0v3 M12 15v2",
  eye: "M2 12Q12 -3 22 12Q12 27 2 12Z M15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0",
  moon: "M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12Z",
  sun: "M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4",
  arrow: "M4 12h16m-6-6 6 6-6 6",
};
function Icon({name, slash=false}: {name:keyof typeof icons; slash?:boolean}) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    <path d={icons[name]}/>{slash && <path d="M3 3l18 18"/>}
  </svg>;
}

function Password({signup, confirm=false}:{signup:boolean; confirm?:boolean}) {
  const [shown,setShown]=useState(false);
  const id=confirm?"confirm":"password";
  return <div>
    <label htmlFor={id}>{confirm?"Confirm password":"Password"}</label>
    <div className="field">
      <Icon name="lock"/>
      <input id={id} name={id} type={shown?"text":"password"} required
        autoComplete={signup?"new-password":"current-password"} minLength={signup?8:1} maxLength={72}
        placeholder={confirm?"Repeat your password":signup?"At least 8 characters":"Enter your password"}/>
      <button type="button" aria-label={`${shown?"Hide":"Show"} ${confirm?"confirmed ":""}password`} onClick={()=>setShown(!shown)}>
        <Icon name="eye" slash={shown}/>
      </button>
    </div>
  </div>;
}

function readTheme(){
  return localStorage.theme==="dark" || (!localStorage.theme && matchMedia("(prefers-color-scheme: dark)").matches);
}
function subscribeTheme(update:()=>void){
  window.addEventListener("themechange",update);
  window.addEventListener("storage",update);
  return ()=>{
    window.removeEventListener("themechange",update);
    window.removeEventListener("storage",update);
  };
}

const api="/api/v1/auth/";

type Account = { username: string; displayName: string };
type Session =
  | { status: "checking" | "anonymous" | "unavailable" }
  | { status: "authenticated"; user: Account };

function readAccount(body: unknown, key: "user" | "data"): Account {
  if (isRecord(body) && body.success === true) {
    const account = body[key];
    if (isRecord(account) && typeof account.username === "string" && account.username) {
      return {
        username: account.username,
        displayName: typeof account.displayName === "string" ? account.displayName.trim() : "",
      };
    }
  }
  throw new Error("The server returned an invalid account response.");
}

function useAuthSession() {
  const [session, setSession] = useState<Session>({ status: "checking" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 10000);
    let mounted = true;
    async function restore() {
      try {
        const user = readAccount(await apiJson(api+"me", { signal: controller.signal, credentials: "same-origin" }), "user");
        if (mounted) setSession({ status: "authenticated", user });
      } catch (failure) {
        if (mounted) setSession({ status: failure instanceof ApiError && failure.status === 401
          ? "anonymous" : "unavailable" });
      } finally {
        window.clearTimeout(timer);
      }
    }
    void restore();
    return () => {
      mounted = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [attempt]);
  return {
    session,
    setSession,
    isCheckingAuth: session.status === "checking",
    retrySession: () => {
      setSession({ status: "checking" });
      setAttempt((value) => value + 1);
    },
  };
}

function loginDestination(): Route {
  const next = new URLSearchParams(window.location.search).get("next");
  if (next) {
    const pathname = next.split(/[?#]/, 1)[0];
    if (routes.some((route) => route.href === pathname)) return next as Route;
  }
  return "/";
}

export function AuthLoading({ dark = false }: { dark?: boolean }) {
  return <main className={dark ? "dark" : ""} aria-busy="true">
    <p role="status">Checking your session…</p>
  </main>;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const dark=useSyncExternalStore(subscribeTheme, readTheme, ()=>false);
  const [signup,setSignup]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const { session, setSession, isCheckingAuth, retrySession } = useAuthSession();
  const pathname = usePathname();
  const router = useRouter();
  const onLogin = pathname === "/login";

  useEffect(() => {
    if (session.status === "anonymous" && !onLogin) {
      const destination = window.location.pathname + window.location.search + window.location.hash;
      router.replace(`/login?${new URLSearchParams({ next: destination })}`);
    } else if (session.status === "authenticated" && onLogin) {
      router.replace(loginDestination());
    }
  }, [session.status, onLogin, router]);

  const sessionExpired=useCallback(()=>{
    setSession({ status: "anonymous" });
    setSignup(false);
    setError("Your session expired. Log in to continue.");
  },[setSession]);

  function switchMode(next:boolean){
    setSignup(next);
    setError("");
  }

  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const form=new FormData(event.currentTarget);
    const value=(key:string)=>String(form.get(key)??"");
    const password=value("password");
    const first=value("first").trim(), last=value("last").trim();
    if(signup && (!first || !last)) return setError("Enter your first and last name.");
    if(signup && password!==value("confirm")) return setError("Passwords do not match.");
    setBusy(true);
    setError("");
    try {
      const payload={email:value("email").trim(),password,...(signup && {
        displayName:first+" "+last,
        username:"cx"+Array.from(crypto.getRandomValues(new Uint8Array(9)), n=>n.toString(16).padStart(2,"0")).join("")
      })};
      const user=readAccount(await apiJson(api+(signup?"register":"login"),jsonPost(payload)),"data");
      setSignup(false);
      setSession({ status: "authenticated", user });
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : "Couldn’t complete authentication. Please try again.");
    } finally {setBusy(false);}
  }

  async function logout() {
    setBusy(true);
    setError("");
    try {
      await apiJson(api+"logout",{method:"POST",signal:AbortSignal.timeout(10000)});
      setSession({ status: "anonymous" });
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) setSession({ status: "anonymous" });
      else setError("Couldn’t log out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const themeControl = (
    <button type="button" className="theme" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      onClick={() => {
        localStorage.theme = dark ? "light" : "dark";
        window.dispatchEvent(new Event("themechange"));
      }}>
      <Icon name={dark ? "sun" : "moon"} />
    </button>
  );

  if (session.status === "authenticated" && !onLogin) {
    return <AppLayout name={session.user.displayName || session.user.username} dark={dark} themeControl={themeControl} busy={busy} error={error}
      onLogout={logout} onSessionExpired={sessionExpired}>{children}</AppLayout>;
  }

  if (session.status === "unavailable") {
    return (
      <main className={dark ? "dark" : ""}>
        <div>
          <p role="alert">Couldn’t verify your session. Please retry.</p>
          <button type="button" className="theme" onClick={retrySession}>Retry</button>
        </div>
      </main>
    );
  }
  if (isCheckingAuth || !onLogin || session.status === "authenticated") return <AuthLoading dark={dark} />;

  return <main className={dark?"dark":""}>
    <Landscape/>
    <header>
      <div className="brand">CopiumX</div>
      {themeControl}
    </header>
    <form onSubmit={submit} onChange={()=>setError("")}>
      <h1>{signup?"Create account":"Welcome back"}</h1>
      <p>{signup?"Sign up for your CopiumX account.":"Log in to your CopiumX account."}</p>
      <fieldset disabled={busy}>
          <div className="tabs">
            {["Log in","Sign up"].map((text,i)=><button key={text} type="button" aria-pressed={signup===Boolean(i)} onClick={()=>switchMode(Boolean(i))}>{text}</button>)}
          </div>
          {signup && <div className="names">
            <label>First name<input name="first" autoComplete="given-name" placeholder="First name" maxLength={60} required/></label>
            <label>Last name<input name="last" autoComplete="family-name" placeholder="Last name" maxLength={60} required/></label>
          </div>}
          <div>
            <label htmlFor="email">Email address</label>
            <div className="field"><Icon name="mail"/><input id="email" name="email" autoComplete="email" type="email" placeholder="you@example.com" required/></div>
          </div>
          <Password key={String(signup)} signup={signup}/>
          {signup && <Password signup confirm/>}
        {error && <span role="alert">{error}</span>}
        <button className="primary">{busy?"Please wait…":signup?"Create account":"Log in"}<Icon name="arrow"/></button>
      </fieldset>
    </form>
  </main>;
}
