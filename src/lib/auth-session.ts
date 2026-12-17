import { cookies } from "next/headers";
import { isSupabaseConfigured } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { DEMO_SESSION_COOKIE } from "@/lib/supabase/middleware";

export interface SessionInfo {
  authenticated: boolean;
  email: string | null;
}

/**
 * Checks whether the current visitor has an active session
 * (Supabase Auth or local Demo cookie) without redirecting.
 */
export async function getSessionInfo(): Promise<SessionInfo> {
  try {
    if (!isSupabaseConfigured()) {
      const cookieStore = await cookies();
      const active = cookieStore.get(DEMO_SESSION_COOKIE)?.value === "active";
      return {
        authenticated: active,
        email: active ? "demo@agendaflow.dev" : null,
      };
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    return {
      authenticated: Boolean(user),
      email: user?.email ?? null,
    };
  } catch {
    return { authenticated: false, email: null };
  }
}
