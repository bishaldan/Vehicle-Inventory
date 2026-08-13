"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { SiteHeader } from "@/components/site-header";
import { useAuth } from "@/components/auth-provider";
import { apiFetch } from "@/lib/api";

export default function RegisterPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const registration = await apiFetch<{
        verificationRequired: boolean;
        developmentVerificationToken?: string;
      }>("/auth/register", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if (registration.developmentVerificationToken) {
        await apiFetch("/auth/verify-email", {
          method: "POST",
          body: JSON.stringify({
            token: registration.developmentVerificationToken,
          }),
        });
        await login(email, password);
        router.push("/account?welcome=1");
      } else {
        setMessage("Check your email for the verification link, then sign in.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Registration failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main>
      <SiteHeader compact />
      <section className="auth-layout">
        <div className="auth-aside auth-aside-light">
          <p className="eyebrow">Travel with confidence</p>
          <h2>Register once, then keep every booking detail close.</h2>
          <ul className="check-list">
            <li>Private document verification</li>
            <li>Transparent NPR or USD pricing</li>
            <li>Online agreements and receipts</li>
          </ul>
        </div>
        <form className="auth-card" onSubmit={submit}>
          <p className="eyebrow">Customer registration</p>
          <h1>Create your account.</h1>
          {error && <div className="alert alert-error">{error}</div>}
          {message && <div className="alert alert-success">{message}</div>}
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
              autoComplete="new-password"
              minLength={10}
              onChange={(event) => setPassword(event.target.value)}
              required
              type="password"
              value={password}
            />
            <small>At least 10 characters with uppercase, lowercase, and a number.</small>
          </label>
          <label>
            Confirm password
            <input
              autoComplete="new-password"
              minLength={10}
              onChange={(event) => setConfirm(event.target.value)}
              required
              type="password"
              value={confirm}
            />
          </label>
          <button className="button button-primary" disabled={busy} type="submit">
            {busy ? "Creating account…" : "Create account"}
          </button>
          <p className="auth-footnote">
            Already registered? <Link href="/auth/login">Sign in</Link>
          </p>
        </form>
      </section>
    </main>
  );
}
