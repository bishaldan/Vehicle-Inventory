"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";

export default function DashboardRouter() {
  const { loading, user } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace("/auth/login?next=/dashboard");
    else if (user.role === "CUSTOMER") router.replace("/account");
    else if (user.role === "DRIVER") router.replace("/driver");
    else router.replace("/admin");
  }, [loading, user, router]);

  return <div className="center-screen">Opening your dashboard…</div>;
}
