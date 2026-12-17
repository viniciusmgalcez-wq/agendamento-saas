"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAppUrl, isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { DEMO_SESSION_COOKIE } from "@/lib/supabase/middleware";
import { logSecurityEvent } from "@/lib/security-audit";
import {
  deleteAccountSchema,
  loginSchema,
  signupSchema,
  type DeleteAccountInput,
  type LoginInput,
  type SignupInput,
} from "@/lib/validations";

export interface AuthActionResult {
  error?: string;
  url?: string;
}

export async function signInWithGoogleAction(): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, "active", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    await logSecurityEvent({
      category: "auth",
      action: "login_google_demo",
      severity: "info",
    });
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const redirectTo = `${getAppUrl()}/auth/callback?next=/dashboard`;

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo,
      queryParams: {
        access_type: "offline",
        prompt: "consent",
      },
    },
  });

  if (error || !data.url) {
    return {
      error:
        "Google OAuth ainda não foi habilitado no projeto Supabase (Authentication → Providers → Google).",
    };
  }

  return { url: data.url };
}

export async function signInAction(input: LoginInput): Promise<AuthActionResult> {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, "active", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    redirect("/dashboard");
  }

  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    await logSecurityEvent({
      category: "auth",
      action: "login_password_failed",
      severity: "warning",
      metadata: { reason: "invalid_credentials" },
    });
    return { error: "E-mail ou senha inválidos." };
  }

  await logSecurityEvent({
    userId: authData.user?.id,
    category: "auth",
    action: "login_password_success",
    severity: "info",
  });

  redirect("/dashboard");
}

/**
 * Onboarding / Signup flow: creates Supabase Auth user + initial multi-tenant
 * organization, default Mon-Fri availability, and a starter service.
 */
export async function signUpAction(input: SignupInput): Promise<AuthActionResult> {
  const parsed = signupSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Dados inválidos." };
  }

  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, "active", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    redirect("/dashboard");
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  // Check slug availability BEFORE creating auth user to avoid orphan accounts
  const { data: existingSlug } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", parsed.data.slug)
    .maybeSingle();

  if (existingSlug) {
    return { error: "Este link público (slug) já está em uso. Escolha outro." };
  }

  // Create confirmed user via Admin API so onboarding succeeds cleanly without RLS failure
  const { data: createdAuth, error: authError } =
    await admin.auth.admin.createUser({
      email: parsed.data.email,
      password: parsed.data.password,
      email_confirm: true,
      user_metadata: { organization_name: parsed.data.organizationName },
    });

  if (authError || !createdAuth.user) {
    const msg = authError?.message ?? "";
    if (msg.toLowerCase().includes("already") || msg.toLowerCase().includes("registered")) {
      return {
        error: "Este e-mail já está cadastrado. Faça login ou use outro e-mail.",
      };
    }
    return {
      error: msg || "Não foi possível criar a conta.",
    };
  }

  const userId = createdAuth.user.id;

  // Provision tenant organization + starter service + default Mon-Fri schedule with lunch break
  const { data: org, error: orgError } = await admin
    .from("organizations")
    .insert({
      owner_id: userId,
      name: parsed.data.organizationName,
      slug: parsed.data.slug,
      timezone: parsed.data.timezone,
      plan: "free",
    })
    .select("id")
    .single();

  if (orgError || !org) {
    // Rollback auth user if organization creation failed
    await admin.auth.admin.deleteUser(userId);
    return {
      error:
        orgError?.code === "23505"
          ? "Este slug já está em uso. Escolha outro."
          : orgError?.message || "Erro ao criar organização.",
    };
  }

  await Promise.all([
    admin.from("services").insert({
      organization_id: org.id,
      name: "Atendimento Padrão",
      description: "Sessão inicial configurada automaticamente.",
      duration_minutes: 60,
      buffer_minutes: 0,
      price_cents: 15000,
      deposit_cents: 0,
      active: true,
    }),
    admin.from("availability_rules").insert(
      [1, 2, 3, 4, 5].map((day) => ({
        organization_id: org.id,
        day_of_week: day,
        start_time: "09:00",
        end_time: "18:00",
        enabled: true,
        breaks: [{ label: "Almoço", start_time: "12:00", end_time: "13:00" }],
      }))
    ),
  ]);

  // Sign in immediately to issue HTTPOnly session cookies
  const supabase = await createClient();
  const { error: signInErr } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  await logSecurityEvent({
    organizationId: org.id,
    userId,
    category: "auth",
    action: "signup_password_success",
    severity: "info",
    metadata: { slug: parsed.data.slug },
  });

  if (signInErr) {
    redirect("/login");
  }

  redirect("/dashboard");
}

/**
 * 1-click Demo Login for recruiters and portfolio visitors.
 * In Supabase mode, signs in using the seeded demo account credentials.
 * In Demo mode (no env vars), sets an HTTPOnly demo session cookie.
 */
export async function signInDemoAction(): Promise<AuthActionResult> {
  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.set(DEMO_SESSION_COOKIE, "active", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });
    redirect("/dashboard");
  }

  const email = process.env.NEXT_PUBLIC_DEMO_EMAIL || "demo@agendaflow.dev";
  const password = process.env.DEMO_USER_PASSWORD || "Demo123456!";

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return {
      error:
        "Conta demo não encontrada no Supabase. Execute supabase/seed.sql ou configure DEMO_USER_PASSWORD.",
    };
  }

  redirect("/dashboard");
}

export async function signOutAction(): Promise<void> {
  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.delete(DEMO_SESSION_COOKIE);
    redirect("/login");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user) {
    await logSecurityEvent({
      userId: user.id,
      category: "auth",
      action: "logout",
      severity: "info",
    });
  }
  await supabase.auth.signOut();
  redirect("/login");
}

/**
 * Permanently deletes the authenticated user's account and all associated
 * organization data (LGPD Art. 18, VI — Direito de Eliminação) after
 * double user confirmation.
 */
export async function deleteAccountAction(
  input: DeleteAccountInput
): Promise<AuthActionResult> {
  const parsed = deleteAccountSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Confirmação inválida para excluir a conta.",
    };
  }

  if (!isSupabaseConfigured()) {
    const cookieStore = await cookies();
    cookieStore.delete(DEMO_SESSION_COOKIE);
    redirect("/login?accountDeleted=1");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { error: "Sessão expirada. Entre novamente para excluir sua conta." };
  }

  const demoEmail = (
    process.env.NEXT_PUBLIC_DEMO_EMAIL || "demo@agendaflow.dev"
  ).toLowerCase();

  if (user.email?.toLowerCase() === demoEmail) {
    return {
      error:
        "A conta de demonstração pública não pode ser excluída. Crie sua própria conta para usar esta função.",
    };
  }

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();

  // Fetch user's organization(s) so we can delete appointments before services (ON DELETE RESTRICT)
  const { data: orgs } = await admin
    .from("organizations")
    .select("id")
    .eq("owner_id", user.id);

  const orgIds = (orgs ?? []).map((o) => o.id);

  await logSecurityEvent({
    organizationId: orgIds[0] ?? null,
    userId: user.id,
    category: "data_privacy",
    action: "account_deleted",
    severity: "warning",
    metadata: { organizations_removed: orgIds.length },
  });

  if (orgIds.length > 0) {
    const { error: aptErr } = await admin
      .from("appointments")
      .delete()
      .in("organization_id", orgIds);
    if (aptErr) {
      return {
        error: "Não foi possível remover os agendamentos vinculados à conta.",
      };
    }

    const { error: orgErr } = await admin
      .from("organizations")
      .delete()
      .in("id", orgIds);
    if (orgErr) {
      return {
        error: "Não foi possível remover os dados da empresa.",
      };
    }
  }

  const { error: deleteUserErr } = await admin.auth.admin.deleteUser(user.id);
  if (deleteUserErr) {
    return {
      error: "Não foi possível excluir o usuário. Tente novamente.",
    };
  }

  await supabase.auth.signOut();
  redirect("/login?accountDeleted=1");
}
