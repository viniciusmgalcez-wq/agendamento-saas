import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/queries";
import { resolveActiveTab } from "@/lib/sidebar";
import { DashboardClient } from "@/components/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const [data, resolvedParams] = await Promise.all([
    getDashboardData(),
    searchParams,
  ]);

  if (!data) {
    redirect("/login");
  }

  const initialTab = resolveActiveTab(
    resolvedParams.tab,
    data.organization.sidebar_config
  );

  return <DashboardClient initialData={data} initialTab={initialTab} />;
}
