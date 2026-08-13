"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "./auth-provider";

export function SiteHeader({ compact = false }: { compact?: boolean }) {
  const { user, logout } = useAuth();
  const router = useRouter();
  const destination =
    user?.role === "CUSTOMER"
      ? "/account"
      : user?.role === "DRIVER"
        ? "/driver"
        : "/admin";

  return (
    <header className={`site-header ${compact ? "site-header-compact" : ""}`}>
      <Link className="brand" href="/">
        <span className="brand-mark">UR</span>
        <span>Ujwal Rental</span>
      </Link>
      <nav aria-label="Primary navigation">
        <Link href="/#vehicles">Vehicles</Link>
        <Link href="/#process">How it works</Link>
        <Link href="/search">Book now</Link>
      </nav>
      <div className="header-actions">
        {user ? (
          <>
            <Link className="button button-small button-outline" href={destination}>
              Dashboard
            </Link>
            <button
              className="link-button"
              onClick={() => void logout().then(() => router.push("/"))}
              type="button"
            >
              Sign out
            </button>
          </>
        ) : (
          <>
            <Link className="link-button" href="/auth/login">
              Sign in
            </Link>
            <Link className="button button-small button-dark" href="/auth/register">
              Create account
            </Link>
          </>
        )}
      </div>
    </header>
  );
}
