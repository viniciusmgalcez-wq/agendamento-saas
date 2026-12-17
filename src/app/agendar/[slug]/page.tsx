import { notFound } from "next/navigation";
import Link from "next/link";
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { CalendarCheck, Globe, ShieldCheck } from "lucide-react";
import { getBusySlotsForOrg, getPublicOrganizationBySlug } from "@/lib/queries";
import { getBrandPalette, normalizeThemeConfig } from "@/lib/branding";
import { getDayUtcRange } from "@/lib/slots";
import { BookingFlow } from "@/components/booking-flow";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";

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
  const initialBusySlots = await getBusySlotsForOrg(slug, from, to);
  const brand = normalizeThemeConfig(organization.theme_config);
  const palette = getBrandPalette(brand);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <Link
            href={brand.hidePoweredBy ? `/agendar/${organization.slug}` : "/"}
            className="flex items-center gap-2.5 font-semibold text-slate-900 dark:text-white"
          >
            {brand.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brand.logoUrl}
                alt={organization.name}
                className="h-8 w-8 rounded-lg object-cover"
              />
            ) : (
              <span
                className="flex h-8 w-8 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: palette.primaryHex }}
              >
                <CalendarCheck className="h-4 w-4" aria-hidden="true" />
              </span>
            )}
            <span>{brand.hidePoweredBy ? organization.name : "AgendaFlow"}</span>
          </Link>

          <div className="flex items-center gap-2">
            <Badge variant="outline" className="hidden gap-1.5 sm:inline-flex">
              <Globe
                className="h-3.5 w-3.5"
                style={{ color: palette.primaryHex }}
                aria-hidden="true"
              />
              Fuso: {organization.timezone}
            </Badge>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {brand.coverBannerText && (
        <div
          className="px-4 py-2 text-center text-xs font-medium text-white sm:text-sm"
          style={{ backgroundColor: palette.primaryHex }}
        >
          {brand.coverBannerText}
        </div>
      )}

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white">
              {organization.name}
            </h1>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Agendamento Online
            </Badge>
          </div>
          {organization.description && (
            <p className="mt-2 max-w-2xl text-sm text-slate-600 sm:text-base dark:text-slate-400">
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
