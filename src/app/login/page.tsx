import Link from "next/link";
import { CalendarCheck, ArrowLeft } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "@/components/login-form";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  const demoMode = !isSupabaseConfigured();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 dark:bg-slate-950">
      <div className="mb-6 flex w-full max-w-md items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Voltar para o início
        </Link>
        <ThemeToggle />
      </div>

      <main id="main-content" className="w-full max-w-md">
        <Card>
          <CardHeader className="text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
              <CalendarCheck className="h-6 w-6" aria-hidden="true" />
            </div>
            <CardTitle className="text-xl">Acessar AgendaFlow</CardTitle>
            <CardDescription>
              Gerencie sua agenda, equipe, serviços e conformidade LGPD.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <LoginForm demoMode={demoMode} />
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
