import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getPublicAppointmentByToken,
  getPublicOrganizationBySlug,
} from "@/lib/queries";
import { BrandWordmark } from "@/components/brand-logo";
import { ManageBookingClient } from "@/components/manage-booking-client";
import { ThemeToggle } from "@/components/theme-toggle";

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
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="AgendaFlow — Página inicial">
            <BrandWordmark subtitle={null} />
          </Link>
          <ThemeToggle />
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <ManageBookingClient
          appointment={appointment}
          organization={organization}
          serverNowIso={serverNowIso}
        />
      </main>
    </div>
  );
}
