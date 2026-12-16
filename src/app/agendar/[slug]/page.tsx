import { notFound } from "next/navigation";
import Link from "next/link";
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { CalendarCheck, Globe, ShieldCheck } from "lucide-react";
import { getBusySlotsForOrg, getPublicOrganizationBySlug } from "@/lib/queries";
import { getDayUtcRange } from "@/lib/slots";
import { BookingFlow } from "@/components/booking-flow";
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

          <Badge variant="outline" className="gap-1.5">
            <Globe className="h-3.5 w-3.5 text-emerald-600" />
            Fuso: {organization.timezone}
          </Badge>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold tracking-tight text-slate-950">
              {organization.name}
            </h1>
            <Badge variant="success" className="gap-1">
              <ShieldCheck className="h-3.5 w-3.5" />
              Agendamento Online
            </Badge>
          </div>
          {organization.description && (
            <p className="mt-2 max-w-2xl text-slate-600">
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
