"use client";

import React, { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "./AuthProvider";
import { UserRole } from "@/types/auth";

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRole?: UserRole;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRole,
}) => {
  const { session, hasPermission } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const locale = pathname.split("/")[1] || "en";
  const onboardingPath = `/${locale}/dashboard/brand/onboarding`;
  const isOnboardingRoute = pathname === onboardingPath;

  useEffect(() => {
    if (session.status === "unauthenticated") {
      router.replace(`/${locale}/login`);
      return;
    }
    if (session.status !== "authenticated" || !session.user) return;

    if (!session.user.workspaceId) {
      if (!isOnboardingRoute) router.replace(onboardingPath);
      return;
    }

    if (isOnboardingRoute) {
      router.replace(`/${locale}/dashboard/brand`);
      return;
    }

    if (requiredRole && !hasPermission(requiredRole)) {
      // Forbidden: Redirect back to main dashboard
      router.replace(`/${locale}/dashboard`);
    }
  }, [session.status, session.user, requiredRole, hasPermission, router, pathname, locale, onboardingPath, isOnboardingRoute]);

  if (session.status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--background)]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-10 h-10 border-4 border-[var(--color-accent-600)] border-t-transparent rounded-full animate-spin" />
          <p className="text-xs font-semibold text-[var(--text-muted)] tracking-wider uppercase">Loading security context...</p>
        </div>
      </div>
    );
  }

  if (session.status === "unauthenticated") {
    return null;
  }

  if (session.status === "authenticated" && session.user && !session.user.workspaceId && !isOnboardingRoute) {
    return null;
  }

  if (requiredRole && !hasPermission(requiredRole)) {
    return null;
  }

  return <>{children}</>;
};
