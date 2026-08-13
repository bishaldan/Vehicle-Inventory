"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { SiteHeader } from "@/components/site-header";
import {
  AdminMfaRequiredError,
  useAuth,
} from "@/components/auth-provider";

function LoginForm() {
  const { login, verifyAdminLogin } = useAuth();
  const router = useRouter();
  const search = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [challengeToken, setChallengeToken] = useState("");
  const [code, setCode] = useState("");
  const [developmentCode, setDevelopmentCode] = useState("");

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const user = await login(email, password);
      const requested = search.get("next");
      router.push(
        requested ??
          (user.role === "CUSTOMER"
            ? "/account"
            : user.role === "DRIVER"
              ? "/driver"
              : "/admin"),
      );
    } catch (caught) {
      if (caught instanceof AdminMfaRequiredError) {
        setChallengeToken(caught.challengeToken);
        setDevelopmentCode(caught.developmentCode ?? "");
        setError("");
      } else {
        setError(caught instanceof Error ? caught.message : "Sign in failed");
      }
    } finally {
      setBusy(false);
    }
  }

  async function verify(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await verifyAdminLogin(challengeToken, code);
      router.push("/admin");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Verification failed");
    } finally {
      setBusy(false);
    }
  }

  if (challengeToken) {
    return (
      <form className="auth-card" onSubmit={verify}>
        <p className="eyebrow">Administrator security</p>
        <h1>Enter your login code.</h1>
        <p className="muted">
          We sent a six-digit code to the administrator email address. It expires
          in ten minutes.
        </p>
        {developmentCode && (
          <div className="alert alert-success">
            Development email preview code: <strong>{developmentCode}</strong>
          </div>
        )}
        {error && <div className="alert alert-error">{error}</div>}
        <label>
          Six-digit code
          <input
            autoComplete="one-time-code"
            inputMode="numeric"
            maxLength={6}
            minLength={6}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))}
            pattern="[0-9]{6}"
            required
            value={code}
          />
        </label>
        <button className="button button-primary" disabled={busy || code.length !== 6} type="submit">
          {busy ? "Verifying…" : "Verify and sign in"}
        </button>
        <button
          className="link-button"
          onClick={() => {
            setChallengeToken("");
            setCode("");
          }}
          type="button"
        >
          Use a different account
        </button>
      </form>
    );
  }

  return (
    <form className="auth-card" onSubmit={submit}>
      <p className="eyebrow">Welcome back</p>
      <h1>Sign in to continue.</h1>
      <p className="muted">Manage bookings, documents, assignments, and operations.</p>
      {error && <div className="alert alert-error">{error}</div>}
      <label>
        Email address
        <input
          autoComplete="email"
          onChange={(event) => setEmail(event.target.value)}
          required
          type="email"
          value={email}
        />
      </label>
      <label>
        Password
        <input
          autoComplete="current-password"
          minLength={10}
          onChange={(event) => setPassword(event.target.value)}
          required
          type="password"
          value={password}
        />
      </label>
      <button className="button button-primary" disabled={busy} type="submit">
        {busy ? "Signing in…" : "Sign in"}
      </button>
      <p className="auth-footnote">
        New customer? <Link href="/auth/register">Create an account</Link>
      </p>
    </form>
  );
}

export default function LoginPage() {
  return (
    <main>
      <SiteHeader compact />
      <section className="auth-layout">
        <div className="auth-aside">
          <p className="eyebrow">One account, every trip</p>
          <h2>Your journey, documents, payments, and receipts in one place.</h2>
        </div>
        <Suspense fallback={<div className="auth-card">Loading…</div>}>
          <LoginForm />
        </Suspense>
      </section>
    </main>
  );
}
