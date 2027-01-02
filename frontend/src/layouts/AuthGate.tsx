"use client";

import { createContext, useCallback, useContext, useEffect, useSyncExternalStore, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { Route } from "next";
import { AppLayout } from "./AppLayout";
import { routes } from "./routes";
import { ApiError, apiJson, isRecord } from "../lib/api";
import { AuthIcon } from "./AuthIcon";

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

export function readAccount(body: unknown, key: "user" | "data"): Account {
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

export function AuthLoading({ dark = false, title }: { dark?: boolean; title?: string }) {
  return <main className={dark ? "dark" : ""} aria-busy="true">
    {title && <header><div className="brand">CopiumX</div></header>}
    <div>
      {title && <h1>{title}</h1>}
      <p role="status">Checking your session…</p>
    </div>
  </main>;
}

export function AuthUnavailable({ dark, retrySession }: { dark: boolean; retrySession: () => void }) {
  return (
    <main className={dark ? "dark" : ""}>
      <div>
        <p role="alert">Couldn’t verify your session. Please retry.</p>
        <button type="button" className="theme" onClick={retrySession}>Retry</button>
      </div>
    </main>
  );
}

type LoginSession = {
  status: Session["status"];
  dark: boolean;
  themeControl: ReactNode;
  sessionMessage: string;
  completeLogin: (user: Account) => void;
  retrySession: () => void;
};

const LoginSessionContext = createContext<LoginSession | null>(null);

export function useLoginSession() {
  const session = useContext(LoginSessionContext);
  if (!session) throw new Error("The login page requires AuthGate.");
  return session;
}

export function RequireSession({ children }: { children: ReactNode }) {
  const { status, dark, retrySession } = useLoginSession();
  const pathname = usePathname();
  const route = routes.find(({ href }) => href === pathname);

  if (status === "authenticated") return children;
  if (status === "unavailable") return <AuthUnavailable dark={dark} retrySession={retrySession} />;
  return <AuthLoading dark={dark} title={route?.label} />;
}

export function AuthGate({ children }: { children: ReactNode }) {
  const dark=useSyncExternalStore(subscribeTheme, readTheme, ()=>false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const { session, setSession, retrySession } = useAuthSession();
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
    setError("Your session expired. Log in to continue.");
  },[setSession]);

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
      <AuthIcon name={dark ? "sun" : "moon"} />
    </button>
  );

  return (
    <LoginSessionContext.Provider value={{
      status: session.status,
      dark,
      themeControl,
      sessionMessage: error,
      completeLogin: (user) => {
        setError("");
        setSession({ status: "authenticated", user });
      },
      retrySession,
    }}>
      {!onLogin && session.status === "authenticated" ? (
        <AppLayout name={session.user.displayName || session.user.username} dark={dark} themeControl={themeControl}
          busy={busy} error={error} onLogout={logout} onSessionExpired={sessionExpired}>
          {children}
        </AppLayout>
      ) : children}
    </LoginSessionContext.Provider>
  );
}
