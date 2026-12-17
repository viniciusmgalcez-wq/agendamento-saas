import { notFound } from "next/navigation";
import Link from "next/link";
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { Globe, ShieldCheck } from "lucide-react";
import { getBusySlotsForOrg, getPublicOrganizationBySlug } from "@/lib/queries";
import { getSessionInfo } from "@/lib/auth-session";
import { normalizeThemeConfig } from "@/lib/branding";
import { getDayUtcRange } from "@/lib/slots";
import { BookingFlow } from "@/components/booking-flow";
import { BrandMark } from "@/components/brand-logo";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export default async function PublicBookingPage({ params }: PageProps) {
  const { slug } = await params;
  const organization = await getPublicOrganizationBySlug(slug);

  if (!organization) {
    notFound();
  }

  const enabledDays = new Set(
    organization.availability_rules.filter((r) => r.enabled).map((r) => r.day_of_week)
  );
  const overridesMap = new Map(
    (organization.availability_overrides ?? []).map((ov) => [ov.override_date, ov])
  );

  // Pick the first enabled date within the next 14 days (skipping full-day blocks)
  const serverNow = new Date();
  const nowInTz = new TZDate(serverNow.getTime(), organization.timezone);
  let initialDateStr = format(addDays(nowInTz, 1), "yyyy-MM-dd");

  for (let offset = 1; offset <= 14; offset++) {
    const candidate = addDays(nowInTz, offset);
    const candidateStr = format(candidate, "yyyy-MM-dd");
    const override = overridesMap.get(candidateStr);
    const isAvailable = override
      ? !override.is_blocked
      : enabledDays.has(candidate.getDay());
    if (isAvailable) {
      initialDateStr = candidateStr;
      break;
    }
  }

  const { from, to } = getDayUtcRange(initialDateStr, organization.timezone);
  const [initialBusySlots, session] = await Promise.all([
    getBusySlotsForOrg(slug, from, to),
    getSessionInfo(),
  ]);
  const brand = normalizeThemeConfig(organization.theme_config);

  return (
    <div
      data-brand={brand.accentColor}
      data-font={brand.fontFamily ?? "inter"}
      className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]"
    >
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href={brand.hidePoweredBy ? `/agendar/${organization.slug}` : "/"}
            className="flex items-center gap-2.5 font-semibold text-[var(--text-primary)]"
          >
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoUrl}
                alt={organization.name}
                className="h-8 w-8 rounded-lg object-cover"
              />
            ) : (
              <BrandMark size="sm" useBrandTokens className="h-8 w-8 rounded-lg" />
            )}
            <span>{brand.hidePoweredBy ? organization.name : "AgendaFlow"}</span>
          </Link>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="hidden gap-1.5 sm:inline-flex">
              <Globe
                className="h-3.5 w-3.5"
                style={{ color: "var(--brand-primary)" }}
                aria-hidden="true"
              />
              Fuso: {organization.timezone}
            </Badge>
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

      {brand.coverBannerText && (
        <div
          className="px-4 py-2 text-center text-xs font-semibold sm:text-sm"
          style={{
            backgroundColor: "var(--brand-primary)",
            color: "var(--brand-on-primary)",
          }}
        >
          {brand.coverBannerText}
        </div>
      )}

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {organization.name}
            </h1>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Agendamento Online
            </Badge>
          </div>
          {organization.description && (
            <p className="mt-2 max-w-2xl text-sm text-[var(--text-muted)] sm:text-base">
              {organization.description}
            </p>
          )}
        </div>

        <BookingFlow
          organization={organization}
          initialDateStr={initialDateStr}
          initialBusySlots={initialBusySlots}
          serverNowIso={serverNow.toISOString()}
        />
      </main>
    </div>
  );
}
