import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sanitizeRedirectPath } from "@/lib/security";
import { logSecurityEvent } from "@/lib/security-audit";
import { slugify } from "@/lib/utils";

/**
 * OAuth 2.0 PKCE Callback Route (Google / SSO — ISO/IEC 27001 A.8.5).
 *  1. Exchanges authorization code for an HTTPOnly Supabase session.
 *  2. Auto-provisions a multi-tenant organization on first Google login.
 *  3. Writes an immutable security audit event (ISO 27001 A.8.15).
 */
export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = sanitizeRedirectPath(searchParams.get("next"), "/dashboard");

  if (!code) {
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Código de autenticação ausente.")}`
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    await logSecurityEvent({
      category: "auth",
      action: "login_google_failed",
      severity: "warning",
      metadata: { reason: error?.message ?? "exchange_failed" },
    });
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent("Falha ao autenticar com o Google. Tente novamente.")}`
    );
  }

  const user = data.user;

  // Ensure user has an organization (auto-provision for first-time Google OAuth users)
  let orgId: string | null = null;
  const { data: existingOrg } = await supabase
    .from("organizations")
    .select("id")
    .eq("owner_id", user.id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (existingOrg?.id) {
    orgId = existingOrg.id;
  } else {
    const displayName =
      (typeof user.user_metadata?.full_name === "string" &&
        user.user_metadata.full_name.trim()) ||
      (user.email ? user.email.split("@")[0] : "Minha Organização");

    const baseSlug = slugify(displayName) || "agenda";
    const uniqueSlug = `${baseSlug}-${user.id.slice(0, 6)}`;

    const { data: createdOrg } = await supabase
      .from("organizations")
      .insert({
        owner_id: user.id,
        name: displayName,
        slug: uniqueSlug,
        timezone: "America/Sao_Paulo",
        plan: "free",
      })
      .select("id")
      .single();

    if (createdOrg?.id) {
      orgId = createdOrg.id;
      await Promise.all([
        supabase.from("services").insert({
          organization_id: createdOrg.id,
          name: "Atendimento Padrão",
          description: "Serviço inicial provisionado automaticamente.",
          duration_minutes: 60,
          buffer_minutes: 0,
          price_cents: 15000,
          deposit_cents: 0,
          active: true,
        }),
        supabase.from("availability_rules").insert(
          [1, 2, 3, 4, 5].map((day) => ({
            organization_id: createdOrg.id,
            day_of_week: day,
            start_time: "09:00",
            end_time: "18:00",
            enabled: true,
          }))
        ),
      ]);

      await logSecurityEvent({
        organizationId: createdOrg.id,
        userId: user.id,
        category: "configuration",
        action: "org_auto_provisioned_google",
        severity: "info",
        metadata: { slug: uniqueSlug },
      });
    }
  }

  await logSecurityEvent({
    organizationId: orgId,
    userId: user.id,
    category: "auth",
    action: "login_google_success",
    severity: "info",
    metadata: { provider: "google" },
  });

  return NextResponse.redirect(`${origin}${next}`);
}
