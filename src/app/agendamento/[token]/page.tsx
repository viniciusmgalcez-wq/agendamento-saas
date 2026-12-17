import { notFound } from "next/navigation";
import Link from "next/link";
import {
  getPublicAppointmentByToken,
  getPublicOrganizationBySlug,
} from "@/lib/queries";
import { getSessionInfo } from "@/lib/auth-session";
import { BrandWordmark } from "@/components/brand-logo";
import { ManageBookingClient } from "@/components/manage-booking-client";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

export default async function ManageAppointmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ confirmado?: string }>;
}) {
  const { token } = await params;
  const { confirmado } = await searchParams;
  const appointment = await getPublicAppointmentByToken(token);

  if (!appointment) {
    notFound();
  }

  const [organization, session] = await Promise.all([
    getPublicOrganizationBySlug(appointment.organization_slug),
    getSessionInfo(),
  ]);
  const serverNowIso = new Date().toISOString();

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="AgendaFlow — Página inicial">
            <BrandWordmark subtitle={null} />
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            {session.authenticated && (
              <>
                <Link href="/dashboard" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Painel
                  </Button>
                </Link>
                <SignOutButton label="Sair" hideLabelOnMobile />
              </>
            )}
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <ManageBookingClient
          appointment={appointment}
          organization={organization}
          serverNowIso={serverNowIso}
          confirmadoParam={confirmado}
        />
      </main>
    </div>
  );
}
