"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { apiFetch, type AuthUser, type Session } from "@/lib/api";

type AuthContextValue = {
  loading: boolean;
  session: Session | null;
  user: AuthUser | null;
  login(email: string, password: string): Promise<AuthUser>;
  verifyAdminLogin(challengeToken: string, code: string): Promise<AuthUser>;
  logout(): Promise<void>;
  setSession(session: Session): void;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const STORAGE_KEY = "ujwal-rental-session";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, updateSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (!stored) {
      setLoading(false);
      return;
    }
    try {
      const parsed = JSON.parse(stored) as Session;
      apiFetch<AuthUser>("/auth/me", {}, parsed.accessToken)
        .then((user) => {
          const next = { ...parsed, user };
          updateSession(next);
          sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        })
        .catch(() => sessionStorage.removeItem(STORAGE_KEY))
        .finally(() => setLoading(false));
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
      setLoading(false);
    }
  }, []);

  const setSession = useCallback((next: Session) => {
    updateSession(next);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await apiFetch<
        | {
            accessToken: string;
            refreshToken: string;
          }
        | {
            mfaRequired: true;
            challengeToken: string;
            developmentCode?: string;
          }
      >("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      if ("mfaRequired" in response) {
        throw new AdminMfaRequiredError(
          response.challengeToken,
          response.developmentCode,
        );
      }
      const user = await apiFetch<AuthUser>(
        "/auth/me",
        {},
        response.accessToken,
      );
      setSession({ ...response, user });
      return user;
    },
    [setSession],
  );

  const verifyAdminLogin = useCallback(
    async (challengeToken: string, code: string) => {
      const tokens = await apiFetch<{
        accessToken: string;
        refreshToken: string;
      }>("/auth/login/verify", {
        method: "POST",
        body: JSON.stringify({ challengeToken, code }),
      });
      const user = await apiFetch<AuthUser>(
        "/auth/me",
        {},
        tokens.accessToken,
      );
      setSession({ ...tokens, user });
      return user;
    },
    [setSession],
  );

  const logout = useCallback(async () => {
    if (session) {
      await apiFetch("/auth/logout", { method: "POST" }, session.accessToken)
        .catch(() => undefined);
    }
    updateSession(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }, [session]);

  const value = useMemo(
    () => ({
      loading,
      session,
      user: session?.user ?? null,
      login,
      verifyAdminLogin,
      logout,
      setSession,
    }),
    [loading, session, login, verifyAdminLogin, logout, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export class AdminMfaRequiredError extends Error {
  constructor(
    readonly challengeToken: string,
    readonly developmentCode?: string,
  ) {
    super("Administrator verification is required");
  }
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}
