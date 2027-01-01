import React from "react";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const navigation = vi.hoisted(() => ({
  params: new URLSearchParams(),
  router: { replace: vi.fn(), refresh: vi.fn(), push: vi.fn() },
}));
const auth = vi.hoisted(() => ({ register: vi.fn() }));

vi.mock("next/link", async () => {
  const ReactModule = await import("react");
  return {
    default: ({ href, children, ...props }: React.AnchorHTMLAttributes<HTMLAnchorElement>) =>
      ReactModule.createElement("a", { ...props, href }, children),
  };
});
vi.mock("next/navigation", () => ({
  useRouter: () => navigation.router,
  useSearchParams: () => navigation.params,
}));
vi.mock("@/components/AuthProvider", () => ({
  useAuth: () => ({ register: auth.register }),
}));
vi.mock("@/components/Input", () => ({
  Input: ({ label, value, onChange, ...props }: {
    label: string;
    value: string;
    onChange: React.ChangeEventHandler<HTMLInputElement>;
    [key: string]: unknown;
  }) => <label>{label}<input aria-label={label} value={value} onChange={onChange} {...props} /></label>,
}));
vi.mock("@/components/Button", () => ({
  Button: ({ children, type }: { children: React.ReactNode; type?: "button" | "submit" }) =>
    <button type={type ?? "button"}>{children}</button>,
}));
vi.mock("@/components/Card", () => {
  const Wrapper = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { Card: Wrapper, CardHeader: Wrapper, CardTitle: Wrapper, CardDescription: Wrapper, CardContent: Wrapper };
});
vi.mock("@/components/marketing/SeorchableLogo", () => ({ SeorchableLogo: () => <span>Logo</span> }));

import RegisterPage from "@/app/[locale]/register/page";

const localeParams = (locale: "fa" | "en") => Object.assign(Promise.resolve({ locale }), {
  status: "fulfilled" as const,
  value: { locale },
}) as Promise<{ locale: string }>;

describe("RegisterPage localized branding", () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    navigation.params = new URLSearchParams();
  });

  it("renders the Persian brand on the Persian registration page", async () => {
    render(<React.Suspense fallback={<p>Loading registration form</p>}><RegisterPage params={localeParams("fa")} /></React.Suspense>);
    expect(await screen.findByText("اوژن")).toBeInTheDocument();
    expect(screen.queryByText("Oxenn")).not.toBeInTheDocument();
  });

  it("renders the lowercase English brand on the English registration page", async () => {
    render(<React.Suspense fallback={<p>Loading registration form</p>}><RegisterPage params={localeParams("en")} /></React.Suspense>);
    expect(await screen.findByText("oxenn")).toBeInTheDocument();
    expect(screen.queryByText("Oxenn")).not.toBeInTheDocument();
  });
});
