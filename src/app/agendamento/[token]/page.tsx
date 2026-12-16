import { notFound } from "next/navigation";
import Link from "next/link";
import { CalendarCheck } from "lucide-react";
import {
  getPublicAppointmentByToken,
  getPublicOrganizationBySlug,
} from "@/lib/queries";
import { ManageBookingClient } from "@/components/manage-booking-client";

export const dynamic = "force-dynamic";

export default async function ManageAppointmentPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const appointment = await getPublicAppointmentByToken(token);

  if (!appointment) {
    notFound();
  }

  const organization = await getPublicOrganizationBySlug(
    appointment.organization_slug
  );
  const serverNowIso = new Date().toISOString();

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2 font-semibold text-slate-900">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <CalendarCheck className="h-4 w-4" />
            </span>
            <span>AgendaFlow</span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-12">
        <ManageBookingClient
          appointment={appointment}
          organization={organization}
          serverNowIso={serverNowIso}
        />
      </main>
    </div>
  );
}
