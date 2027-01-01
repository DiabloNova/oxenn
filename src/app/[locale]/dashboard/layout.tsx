"use client";

import React, { useState, useEffect } from "react";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "@/components/ThemeProvider";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { useAuth } from "@/components/AuthProvider";
import DashboardSidebar from "@/components/navigation/DashboardSidebar";
import DashboardTopbar from "@/components/navigation/DashboardTopbar";
import { HelpCircle, Mail, BookOpen, X } from "lucide-react";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { direction, language } = useTheme();
  const pathname = usePathname();
  const { session } = useAuth();
  const isRtl = language === "fa";

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  // Load collapsed state from localStorage on mount (safe from hydration mismatches)
  useEffect(() => {
    const saved = localStorage.getItem("sidebar-collapsed");
    if (saved !== null) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCollapsed(JSON.parse(saved));
    }
  }, []);

  const handleSetCollapsed = (val: boolean) => {
    setCollapsed(val);
    localStorage.setItem("sidebar-collapsed", JSON.stringify(val));
  };

  // The first-run user has no Workspace yet; keep the onboarding flow isolated
  // from sidebar components that assume a tenant-scoped Workspace context.
  // Account-level settings must remain reachable before a Workspace exists.
  // Use the isolated shell because the shared dashboard chrome assumes a tenant.
  const workspaceId = session.user?.workspaceId?.trim();
  const isUserOnlySession = !workspaceId || workspaceId === "ws-default";

  if (pathname.endsWith("/dashboard/profile") && isUserOnlySession) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]" dir={direction}>
          <main className="mx-auto min-h-screen w-full max-w-[1600px] px-4 py-8 md:px-8 md:py-12">
            {children}
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  if (pathname.endsWith("/dashboard/brand/onboarding")) {
    return (
      <ProtectedRoute>
        <div className="min-h-screen bg-[var(--background)] text-[var(--foreground)]" dir={direction}>
          <main className="mx-auto min-h-screen w-full max-w-[1600px] px-4 py-8 md:px-8 md:py-12">
            {children}
          </main>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="min-h-screen flex bg-[var(--background)] text-[var(--foreground)] relative overflow-hidden" dir={direction}>
        {/* Ambient Background orbs for premium enterprise look */}
        <div className="ambient-bg fixed inset-0 -z-10">
          <div className="ambient-orb orb-1" />
          <div className="ambient-orb orb-2" />
        </div>

        {/* Modular Sidebar */}
        <DashboardSidebar
          collapsed={collapsed}
          setCollapsed={handleSetCollapsed}
          mobileOpen={mobileOpen}
          setMobileOpen={setMobileOpen}
          onHelpClick={() => setHelpOpen(true)}
        />

        {/* Main Workspace Frame */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen relative overflow-hidden">
          {/* Topbar */}
          <DashboardTopbar
            onMenuTrigger={() => setMobileOpen(true)}
            mobileMenuOpen={mobileOpen}
          />

          {/* Page Content viewport container */}
          <main className="flex-1 overflow-y-auto px-4 py-6 md:px-8 md:py-8 max-w-[1600px] w-full mx-auto relative z-10">
            {children}
          </main>

          {/* Footer status row */}
          <footer className="h-11 border-t border-[var(--border)] bg-[rgba(15,23,42,0.15)] backdrop-blur-md flex items-center justify-between px-6 text-[10px] text-[var(--text-muted)] font-semibold select-none shrink-0">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[var(--text-muted)]" />
              <span>{isRtl ? "اوژن" : "oxenn"}</span>
            </div>
            <div className="hidden sm:flex items-center gap-5">
              <span>{isRtl ? "فضای کاری" : "Workspace"}</span>
            </div>
          </footer>
        </div>

        {/* HELP OVERLAY PANEL */}
        <AnimatePresence>
          {helpOpen && (
            <div className="fixed inset-0 z-[120]">
              {/* Backdrop */}
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-black/60 backdrop-blur-sm"
                onClick={() => setHelpOpen(false)}
              />

              {/* Slider Drawer Panel */}
              <motion.div
                initial={{ x: isRtl ? "-100%" : "100%" }}
                animate={{ x: 0 }}
                exit={{ x: isRtl ? "-100%" : "100%" }}
                transition={{ type: "spring", bounce: 0, duration: 0.3 }}
                className={`absolute top-0 bottom-0 ${isRtl ? "left-0" : "right-0"} w-96 max-w-[90vw] bg-[var(--card)] border-[var(--border)] border-l border-r shadow-2xl flex flex-col overflow-hidden text-start`}
              >
                {/* Header */}
                <div className="px-6 py-4 border-b border-[var(--border)] flex items-center justify-between shrink-0">
                  <div className="flex items-center gap-2">
                    <HelpCircle className="text-[var(--sky-blue-500)]" size={18} />
                    <span className="font-black text-sm text-[var(--text-primary)]">
                      {isRtl ? "راهنما و مستندات" : "Help & Workspace Guide"}
                    </span>
                  </div>
                  <button
                    onClick={() => setHelpOpen(false)}
                    className="p-1.5 rounded-full hover:bg-[var(--muted-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                    aria-label="Close help panel"
                  >
                    <X size={16} />
                  </button>
                </div>

                {/* Guide Body */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6">
                  <div className="space-y-2">
                    <h4 className="text-xs font-black text-[var(--text-primary)] uppercase tracking-wider">
                      {isRtl ? "خوش آمدید به مرکز دانش" : "Knowledge Base Portal"}
                    </h4>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {isRtl
                        ? "اوژن به شما کمک می‌کند سهم برند از پاسخ‌ها را در موتورهای پاسخ‌گو مبتنی بر هوش مصنوعی، مانند جمینای (Gemini)، کلود (Claude) و چت‌جی‌پی‌تی (ChatGPT)، بررسی و بهبود دهید."
                        : "Seorchable helps you audit, protect and optimize your brand's prominence inside Generative Search engines (Gemini, ChatGPT, Claude) with precise metrics."}
                    </p>
                  </div>

                  <div className="space-y-3">
                    <h4 className="text-xs font-black text-[var(--text-primary)] uppercase tracking-wider">
                      {isRtl ? "لینک‌های مفید" : "Useful Resources"}
                    </h4>

                    <div className="grid grid-cols-1 gap-2">
                      <a
                        href={`/${language}/docs`}
                        onClick={() => setHelpOpen(false)}
                        className="p-3 rounded-xl border border-[var(--border)] hover:border-[var(--sky-blue-500)]/40 hover:bg-[var(--muted-surface)]/20 transition-all flex items-center gap-3 group"
                      >
                        <BookOpen size={16} className="text-[var(--sky-blue-500)]" />
                        <div className="flex-1">
                          <p className="text-[11px] font-bold text-[var(--text-primary)] group-hover:text-[var(--sky-blue-500)]">
                            {isRtl ? "مستندات توسعه‌دهندگان" : "API Developer Docs"}
                          </p>
                          <span className="text-[9px] text-[var(--text-muted)]">{isRtl ? "اتصال از طریق پروتکل MCP" : "Integrate using MCP server guides"}</span>
                        </div>
                      </a>

                      <a
                        href={`/${language}/contact`}
                        onClick={() => setHelpOpen(false)}
                        className="p-3 rounded-xl border border-[var(--border)] hover:border-[var(--sky-blue-500)]/40 hover:bg-[var(--muted-surface)]/20 transition-all flex items-center gap-3 group"
                      >
                        <Mail size={16} className="text-[var(--orange-500)]" />
                        <div className="flex-1">
                          <p className="text-[11px] font-bold text-[var(--text-primary)] group-hover:text-[var(--orange-500)]">
                            {isRtl ? "پشتیبانی فنی و تیکت" : "Submit Support Request"}
                          </p>
                          <span className="text-[9px] text-[var(--text-muted)]">{isRtl ? "پاسخ‌گویی کمتر از ۲ ساعت" : "Response in under 2 hours"}</span>
                        </div>
                      </a>
                    </div>
                  </div>
                </div>

                {/* Footer status info */}
                <div className="p-4 border-t border-[var(--border)] bg-[var(--background)]/20 text-center text-[10px] text-[var(--text-muted)] font-semibold shrink-0">
                  <span>{isRtl ? "پشتیبانی ۲۴ ساعته اوژن" : "oxenn Support - 24/7 online"}</span>
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </div>
    </ProtectedRoute>
  );
}
