import React from "react";
import { getSession } from "@/services/auth/session";
import { assertWorkspaceUser } from "@/services/auth/authorization";
import { redirect } from "next/navigation";
import { getMarketplaceData, getWorkspacePlan } from "@/services/dashboard-services";
import ServiceMarketplaceClient from "@/components/features/dashboard-services/ServiceMarketplaceClient";

interface ServicesPageProps {
  params: Promise<{ locale: string }>;
}

/**
 * Reusable, authenticated Service Marketplace route.
 * Renders into the Dashboard Shell content viewport.
 */
export default async function ServicesPage({ params }: ServicesPageProps) {
  const { locale } = await params;

  // 1. Resolve session on the server
  const session = await getSession();
  if (session?.status !== "authenticated" || !session.user) redirect(`/${locale}/login`);
  const sessionWorkspaceId = session.user.workspaceId?.trim();
  if (!sessionWorkspaceId || sessionWorkspaceId === "ws-default") {
    redirect(`/${locale}/dashboard/brand/onboarding`);
  }
  const user = assertWorkspaceUser(session.user);
  const workspaceId = user.workspaceId;

  // 2. Fetch data-driven marketplace items mapping catalog config, entitlements, and limits
  const items = getMarketplaceData(workspaceId);
  const activePlan = getWorkspacePlan(workspaceId);

  return (
    <ServiceMarketplaceClient
      initialItems={items}
      user={user}
      activePlan={activePlan}
    />
  );
}
