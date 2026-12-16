"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { DEMO_SESSION_COOKIE } from "@/lib/supabase/middleware";
import {
  loginSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from "@/lib/validations";

export interface AuthActionResult {
  error?: string;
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
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (error) {
    return { error: "E-mail ou senha inválidos." };
  }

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

  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
  });

  if (authError || !authData.user) {
    return {
      error: authError?.message || "Não foi possível criar a conta.",
    };
  }

  const { data: org, error: orgError } = await supabase
    .from("organizations")
    .insert({
      owner_id: authData.user.id,
      name: parsed.data.organizationName,
      slug: parsed.data.slug,
      timezone: parsed.data.timezone,
      plan: "free",
    })
    .select("id")
    .single();

  if (orgError || !org) {
    return {
      error:
        orgError?.code === "23505"
          ? "Este slug já está em uso. Escolha outro."
          : orgError?.message || "Erro ao criar organização.",
    };
  }

  await Promise.all([
    supabase.from("services").insert({
      organization_id: org.id,
      name: "Atendimento Padrão",
      description: "Sessão inicial configurada automaticamente.",
      duration_minutes: 60,
      buffer_minutes: 0,
      price_cents: 15000,
      active: true,
    }),
    supabase.from("availability_rules").insert(
      [1, 2, 3, 4, 5].map((day) => ({
        organization_id: org.id,
        day_of_week: day,
        start_time: "09:00",
        end_time: "18:00",
        enabled: true,
      }))
    ),
  ]);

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
  await supabase.auth.signOut();
  redirect("/login");
}
