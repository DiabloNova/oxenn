import { redirect } from "next/navigation";

/** Legacy route: AI visibility observations belong to the GEO service. */
export default async function LegacyAeoAuditsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/dashboard/geo`);
}
