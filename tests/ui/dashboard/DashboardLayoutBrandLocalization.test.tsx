import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardLayout from "@/app/[locale]/dashboard/layout";

const layoutState = vi.hoisted(() => ({ language: "en" }));

vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ language: layoutState.language, direction: layoutState.language === "fa" ? "rtl" : "ltr" }),
}));
vi.mock("@/components/AuthProvider", () => ({ useAuth: () => ({ session: { user: { workspaceId: "workspace-1" } } }) }));
vi.mock("next/navigation", () => ({ usePathname: () => "/en/dashboard" }));
vi.mock("@/components/ProtectedRoute", () => ({ ProtectedRoute: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/components/navigation/DashboardSidebar", () => ({ default: () => <aside /> }));
vi.mock("@/components/navigation/DashboardTopbar", () => ({ default: () => <header /> }));
vi.mock("framer-motion", () => ({
  motion: { div: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => <div {...props}>{children}</div> },
  AnimatePresence: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));

describe("dashboard layout brand localization", () => {
  afterEach(() => {
    cleanup();
    layoutState.language = "en";
  });

  it("renders the English brand in the dashboard footer", () => {
    layoutState.language = "en";
    render(<DashboardLayout><p>Dashboard content</p></DashboardLayout>);
    expect(screen.getByText("oxenn")).toBeInTheDocument();
    expect(screen.queryByText("OXENN")).not.toBeInTheDocument();
  });

  it("renders the Persian brand in the dashboard footer", () => {
    layoutState.language = "fa";
    render(<DashboardLayout><p>Dashboard content</p></DashboardLayout>);
    expect(screen.getByText("اوژن")).toBeInTheDocument();
    expect(screen.queryByText("OXENN")).not.toBeInTheDocument();
  });
});
