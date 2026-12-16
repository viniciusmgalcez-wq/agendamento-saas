import { notFound } from "next/navigation";
import { TZDate } from "@date-fns/tz";
import { addDays, format } from "date-fns";
import { getBusySlotsForOrg, getPublicOrganizationBySlug } from "@/lib/queries";
import { getDayUtcRange } from "@/lib/slots";
import { BookingFlow } from "@/components/booking-flow";

export const dynamic = "force-dynamic";

export default async function EmbedBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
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
    <div className="min-h-screen bg-transparent p-4">
      <div className="mx-auto max-w-4xl">
        <div className="mb-4">
          <h1 className="text-xl font-bold text-slate-950">{organization.name}</h1>
          {organization.description && (
            <p className="text-xs text-slate-500">{organization.description}</p>
          )}
        </div>

        <BookingFlow
          organization={organization}
          initialDateStr={initialDateStr}
          initialBusySlots={initialBusySlots}
          serverNowIso={serverNow.toISOString()}
        />
      </div>
    </div>
  );
}
