"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { accountRequest, switchReader, type Account } from "@/lib/account";
import { bringGuestProgress } from "@/lib/guestProgress";
import { useAccount, useFlush } from "@/components/ReaderSession";
import { BookOpenIcon } from "@/components/ui/icons";

const headings = {
  login: "Welcome back",
  signup: "Create an account",
  verify: "Finish setting up your account",
  forgot: "Forgot your password?",
  reset: "Choose a new password",
  inbox: "Check your email",
  profile: "Your account",
  storage: "Your guest copy is safe",
};

type Step = keyof typeof headings;
const field = "mt-1.5 w-full rounded-xl border border-zinc-300 px-4 py-3 text-base font-normal outline-teal-700 dark:border-zinc-600";
const secondary = "font-semibold text-teal-800 hover:underline dark:text-teal-300";

export default function AccountPage() {
  const account = useAccount();
  const flush = useFlush();
  const [chosen, setStep] = useState<Step>();
  const step = chosen ?? (account ? "profile" : "login");
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copy, setCopy] = useState<boolean>();
  const [readerId, setReaderId] = useState("");
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    if (window.location.search === "?updated") {
      window.history.replaceState(window.history.state, "", "/account");
      queueMicrotask(() => setMessage("Password updated. Sign in with your new password."));
    }
    function readLink() {
      const fragment = new URLSearchParams(window.location.hash.slice(1));
      const mode = fragment.has("reset") ? "reset" : "verify";
      const secret = fragment.get(mode);
      if (!secret) return;
      window.history.replaceState(window.history.state, "", "/account");
      // Consume links only after hydration, including same-tab navigation.
      queueMicrotask(() => {
        setToken(secret);
        setRecovery(mode === "reset");
        setStep(mode);
        setError("");
        setMessage("");
      });
    }
    readLink();
    window.addEventListener("hashchange", readLink);
    return () => window.removeEventListener("hashchange", readLink);
  }, []);

  const login = step === "login";
  const signup = step === "signup";
  const creating = step === "verify";
  const setting = creating || step === "reset";
  const mail = signup || step === "forgot";

  function change(next: Step, notice = "") {
    setError("");
    setMessage(notice);
    setStep(next);
  }

  async function finishLogin(id: string) {
    if (copy ?? !account) {
      try {
        await bringGuestProgress(id);
      } catch {
        setReaderId(id);
        change("storage");
        return;
      }
    }
    switchReader();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "");
    const password = value("password");
    setError("");
    setPending(true);
    try {
      if (step === "profile") {
        await flush();
        await accountRequest("logout", {});
        switchReader();
      } else if (step === "storage") {
        await finishLogin(readerId);
      } else if (login) {
        const reader = await accountRequest<Account>("login", { identifier: value("identifier").trim(), password });
        await finishLogin(reader.id);
      } else if (setting) {
        if (password !== value("confirm")) throw new Error("The passwords don’t match.");
        await accountRequest(creating ? "verify" : "reset-password", {
          token, password, ...(creating ? { username: value("username") } : {}),
        });
        setToken("");
        if (!creating && account) {
          switchReader("/account?updated");
          return;
        }
        change("login", creating ? "Email verified. Sign in to continue." : "Password updated. Sign in with your new password.");
      } else {
        const address = value("email").trim();
        await accountRequest(signup ? "signup" : "forgot-password", { email: address });
        setEmail(address);
        setRecovery(!signup);
        change("inbox");
      }
    } catch (reason) {
      setError(reason instanceof Error && !(reason instanceof TypeError) ? reason.message : "Can’t reach the server. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const submitText = {
    login: "Sign in", signup: "Send verification link", verify: "Verify and create account",
    forgot: "Send reset link", reset: "Reset password", profile: "Sign out",
    storage: "Retry copying", inbox: "",
  };

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-zinc-50 px-5 py-12 text-zinc-900 dark:bg-black dark:text-zinc-100">
      <Link href="/" className="mb-7 inline-flex items-center gap-2 text-sm font-medium">
        <BookOpenIcon className="size-5" /> Reading Companion
      </Link>
      <section className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white px-6 py-8 shadow-sm sm:px-9 dark:border-zinc-800 dark:bg-zinc-900">
        <h1 className="text-balance text-3xl font-semibold tracking-tight">{headings[step]}</h1>
        {signup && <p className="mt-3 text-sm leading-6">Verify your email first. Then choose your username and password.</p>}
        {step === "forgot" && <p className="mt-3 text-sm">Enter your account email to request a password reset.</p>}
        {step === "profile" && account && (
          <div className="mt-5 break-words">
            <p className="font-semibold">@{account.username}</p>
            <p className="mt-1 text-sm">{account.email} · Verified</p>
            <p className="mt-4 text-sm">Your position, chapter progress, reading goals, notes and highlights sync across devices. Books and chats stay in this browser.</p>
          </div>
        )}
        {step === "storage" && <p role="alert" className="mt-4 text-sm leading-6">
          You’re signed in. There wasn’t enough browser storage or permission to finish copying your progress. Free up space or allow storage, then retry.
        </p>}
        {step === "inbox" ? (
          <div className="mt-4 space-y-5 break-words text-sm leading-6">
            <p role="status">If <strong>{email}</strong> {recovery ? "has an account, you’ll receive a password reset link." : "is available, you’ll receive a verification link."} The link expires in 20 minutes.</p>
            <button className={secondary} onClick={() => change(recovery ? "forgot" : "signup")}>Request another link</button>
          </div>
        ) : (
          <form key={step} onSubmit={submit} className="mt-6 space-y-4 text-sm">
            {message && <p role="status" className="text-teal-800 dark:text-teal-300">{message}</p>}
            {login && <label className="block font-medium">Email or username
              <input className={field} name="identifier" autoComplete="username" autoCapitalize="none" maxLength={254} required />
            </label>}
            {mail && <label className="block font-medium">Email
              <input className={field} name="email" type="email" autoComplete="email" defaultValue={email || account?.email} maxLength={254} required />
            </label>}
            {creating && <label className="block font-medium">Username
              <input className={field} name="username" autoComplete="username" autoCapitalize="none" pattern="[A-Za-z0-9_]{3,30}" minLength={3} maxLength={30} required />
              <span className="mt-1 block text-xs font-normal">Use 3–30 letters, numbers or underscores.</span>
            </label>}
            {(setting || login) && <label className="block font-medium">{login ? "Password" : "New password"}
              <input className={field} name="password" type="password" autoComplete={login ? "current-password" : "new-password"} minLength={setting ? 12 : 1} maxLength={128} required />
              {setting && <span className="mt-1 block text-xs font-normal">Use at least 12 characters.</span>}
            </label>}
            {setting && <label className="block font-medium">Confirm password
              <input className={field} name="confirm" type="password" autoComplete="new-password" minLength={12} maxLength={128} required />
            </label>}
            {login && (
              <>
                <button type="button" className={secondary} onClick={() => change("forgot")}>Forgot password?</button>
                <label className="flex items-start gap-2 leading-5">
                  <input type="checkbox" className="mt-1 accent-teal-800" checked={copy ?? !account} onChange={e => setCopy(e.target.checked)} />
                  Sync my guest progress, notes and highlights to this account. Copy my chats and books on this browser only. Keep my guest copy.
                </label>
              </>
            )}
            {error && <p role="alert" className="text-red-700 dark:text-red-300">{error}</p>}
            <button type="submit" disabled={pending} className="w-full rounded-full bg-zinc-900 px-5 py-3 font-semibold text-white hover:bg-zinc-700 disabled:opacity-60 dark:bg-white dark:text-zinc-900">
              {pending ? "Please wait…" : submitText[step]}
            </button>
          </form>
        )}
        <div className="mt-6 text-center text-sm">
          {login ? <button className={secondary} disabled={pending} onClick={() => change("signup")}>Create an account</button>
            : step === "storage" ? <button className={secondary} disabled={pending} onClick={() => switchReader()}>Continue without copying</button>
            : step === "profile" ? <button className={secondary} onClick={() => change("forgot")}>Reset password</button>
            : <button className={secondary} disabled={pending} onClick={() => change(account ? "profile" : "login")}>
              {account ? "Back to account" : "Back to sign in"}
            </button>}
        </div>
      </section>
      <Link href="/books" className="mt-6 text-sm underline underline-offset-4">{account ? "Back to your books" : "Continue as guest"}</Link>
    </main>
  );
}
