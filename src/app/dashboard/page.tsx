import { redirect } from "next/navigation";
import { getDashboardData } from "@/lib/queries";
import { DashboardClient } from "@/components/dashboard-client";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const data = await getDashboardData();

  if (!data) {
    redirect("/login");
  }

  return <DashboardClient initialData={data} />;
}
