import React, { useState } from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import DashboardSidebar from "@/components/navigation/DashboardSidebar";
import { Tabs } from "@/components/Tabs";

const navigationState = vi.hoisted(() => ({ pathname: "/en/dashboard", language: "en", push: vi.fn() }));

vi.mock("@/components/ThemeProvider", () => ({
  useTheme: () => ({ language: navigationState.language, direction: navigationState.language === "fa" ? "rtl" : "ltr" }),
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({
    session: { user: { name: "Test User", email: "test@example.com" } },
    logout: vi.fn(),
  }),
}));
vi.mock("next/navigation", () => ({
  usePathname: () => navigationState.pathname,
  useRouter: () => ({ push: navigationState.push }),
}));
vi.mock("@/lib/navigation-transition", () => ({
  notifyNavigationStart: vi.fn(),
}));
vi.mock("@/components/marketing/SeorchableLogo", () => ({
  SeorchableLogo: () => <span aria-hidden="true">Logo</span>,
}));
vi.mock("framer-motion", async () => {
  const ReactModule = await import("react");
  type MotionDivProps = React.HTMLAttributes<HTMLDivElement> & {
    initial?: unknown;
    animate?: unknown;
    exit?: unknown;
    transition?: unknown;
  };
  const MotionDiv = ReactModule.forwardRef<HTMLDivElement, MotionDivProps>((props, ref) => {
    const domProps = { ...props };
    delete domProps.initial;
    delete domProps.animate;
    delete domProps.exit;
    delete domProps.transition;
    const children = domProps.children;
    delete domProps.children;
    return ReactModule.createElement("div", { ...domProps, ref }, children);
  });
  MotionDiv.displayName = "MockMotionDiv";
  return {
    motion: { div: MotionDiv },
    AnimatePresence: ({ children }: { children: React.ReactNode }) => ReactModule.createElement(ReactModule.Fragment, null, children),
  };
});

const SidebarHarness = () => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setMobileOpen(true)}>Open navigation</button>
      <DashboardSidebar
        collapsed={collapsed}
        setCollapsed={setCollapsed}
        mobileOpen={mobileOpen}
        setMobileOpen={setMobileOpen}
      />
    </>
  );
};

describe("dashboard navigation accessibility", () => {
  afterEach(() => {
    cleanup();
    navigationState.pathname = "/en/dashboard";
    navigationState.language = "en";
    navigationState.push.mockClear();
  });
  it("localizes the sidebar brand and preserves its desktop/mobile visibility rules", () => {
    const { rerender } = render(<SidebarHarness />);

    expect(screen.getByText("oxenn")).toBeInTheDocument();
    navigationState.language = "fa";
    rerender(<SidebarHarness />);
    expect(screen.getByText("اوژن")).toBeInTheDocument();
    expect(screen.queryByText("OXENN")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "تغییر عرض سایدبار" }));
    expect(screen.queryByText("اوژن")).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));
    expect(screen.getByText("اوژن")).toBeInTheDocument();
  });

  it("traps mobile drawer focus in both directions and restores focus to its trigger", async () => {
    render(<SidebarHarness />);

    const trigger = screen.getByRole("button", { name: "Open navigation" });
    trigger.focus();
    fireEvent.click(trigger);

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const closeButton = screen.getByRole("button", { name: "Close menu" });
    expect(document.activeElement).toBe(closeButton);

    const focusable = Array.from(
      dialog.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), textarea, input, select')
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    last.focus();
    fireEvent.keyDown(last, { key: "Tab" });
    expect(document.activeElement).toBe(first);

    first.focus();
    fireEvent.keyDown(first, { key: "Tab", shiftKey: true });
    expect(document.activeElement).toBe(last);

    fireEvent.click(closeButton);
    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });



  it("opens the account menu with focus and supports vertical menu keyboard navigation", async () => {
    render(<SidebarHarness />);

    const trigger = screen.getByRole("button", { name: /Test User/ });
    trigger.focus();
    fireEvent.click(trigger);

    const menu = screen.getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    await waitFor(() => expect(document.activeElement).toBe(items[0]));

    fireEvent.keyDown(items[0], { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();

    fireEvent.keyDown(items[1], { key: "End" });
    expect(items[items.length - 1]).toHaveFocus();

    fireEvent.keyDown(items[items.length - 1], { key: "Home" });
    expect(items[0]).toHaveFocus();

    fireEvent.keyDown(items[0], { key: "Escape" });
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("keeps Analytics and Agent as independent navigation modes", () => {
    const { rerender } = render(<SidebarHarness />);

    expect(screen.getByRole("button", { name: "Analytics" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Your brand" })).toBeInTheDocument();

    navigationState.pathname = "/en/dashboard/agent";
    rerender(<SidebarHarness />);

    expect(screen.getByRole("button", { name: "Agent" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "New conversation" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Skills" })).toBeInTheDocument();
    expect(screen.getByText("Conversation history")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Test User/ })).toBeInTheDocument();

    navigationState.pathname = "/en/dashboard";
    rerender(<SidebarHarness />);

    expect(screen.getByRole("button", { name: "Analytics" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Your brand" })).toBeInTheDocument();
  });

  it("only exposes desktop submenu controls while their target is rendered", () => {
    render(<SidebarHarness />);

    const expand = screen.getByRole("button", { name: "Expand submenu" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).not.toHaveAttribute("aria-controls");

    fireEvent.click(expand);

    const collapse = screen.getByRole("button", { name: "Collapse submenu" });
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    const controlledId = collapse.getAttribute("aria-controls");
    expect(controlledId).toBeTruthy();
    expect(document.getElementById(controlledId!)).toBeInTheDocument();

    fireEvent.click(collapse);
    expect(screen.getByRole("button", { name: "Expand submenu" })).not.toHaveAttribute("aria-controls");
  });

  it("keeps mobile submenu aria-controls synchronized with the rendered drawer target", () => {
    render(<SidebarHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Open navigation" }));

    const dialog = screen.getByRole("dialog", { name: "Navigation" });
    const expand = within(dialog).getByRole("button", { name: "Expand submenu" });
    expect(expand).toHaveAttribute("aria-expanded", "false");
    expect(expand).not.toHaveAttribute("aria-controls");

    fireEvent.click(expand);

    const collapse = within(dialog).getByRole("button", { name: "Collapse submenu" });
    const controlledId = collapse.getAttribute("aria-controls");
    expect(collapse).toHaveAttribute("aria-expanded", "true");
    expect(controlledId).toBeTruthy();
    expect(dialog.querySelector(`#${controlledId}`)).toBeInTheDocument();
  });

  it("does not expose stale submenu controls in the collapsed desktop rail", () => {
    const { container } = render(<SidebarHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Toggle Sidebar Collapse" }));

    expect(container.querySelectorAll('[aria-controls^="dashboard-nav-submenu-"]')).toHaveLength(0);
  });

  it("expands the collapsed SEO group before exposing its submenu and preserves overview navigation when expanded", () => {
    render(<SidebarHarness />);

    fireEvent.click(screen.getByRole("button", { name: "Toggle Sidebar Collapse" }));

    const collapsedSeoControl = screen.getByRole("button", { name: "Brand search rankings (SEO)" });
    expect(screen.queryByRole("button", { name: "Expand submenu" })).not.toBeInTheDocument();
    expect(screen.queryByText("Domain verification")).not.toBeInTheDocument();

    fireEvent.click(collapsedSeoControl);

    expect(navigationState.push).not.toHaveBeenCalled();
    expect(screen.getByText("Domain verification")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collapse submenu" })).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(screen.getByRole("button", { name: "Brand search rankings (SEO)" }));
    expect(navigationState.push).toHaveBeenCalledWith("/en/dashboard/seo");
  });

  it("supports controlled desktop sidebar collapse and expansion without losing navigation controls", () => {
    render(<SidebarHarness />);

    expect(screen.getByText("Your brand")).toBeInTheDocument();
    const collapseButton = screen.getByRole("button", { name: "Toggle Sidebar Collapse" });

    fireEvent.click(collapseButton);
    expect(screen.queryByText("Your brand")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Your brand" })).toBeInTheDocument();

    fireEvent.click(collapseButton);
    expect(screen.getByText("Your brand")).toBeInTheDocument();
  });

  it("exposes tab semantics and activates adjacent tabs with direction-aware arrow keys", () => {
    render(
      <div dir="rtl">
        <Tabs
          tabs={[
            { id: "overview", label: "Overview", content: <p>Overview panel</p> },
            { id: "sources", label: "Sources", content: <p>Sources panel</p> },
            { id: "topics", label: "Topics", content: <p>Topics panel</p> },
          ]}
        />
      </div>
    );

    const tabs = screen.getAllByRole("tab");
    expect(tabs).toHaveLength(3);
    expect(tabs[0]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Overview panel");

    fireEvent.keyDown(tabs[0], { key: "ArrowRight" });
    expect(tabs[2]).toHaveFocus();
    expect(tabs[2]).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Topics panel");

    fireEvent.keyDown(tabs[2], { key: "Home" });
    expect(tabs[0]).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Overview panel");

    fireEvent.keyDown(tabs[0], { key: "End" });
    expect(tabs[2]).toHaveFocus();
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Topics panel");
  });
});
