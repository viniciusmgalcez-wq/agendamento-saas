import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { getSessionInfo } from "@/lib/auth-session";
import { BrandMark, BrandWordmark } from "@/components/brand-logo";
import { LoginForm } from "@/components/login-form";
import { SignOutButton } from "@/components/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ accountDeleted?: string }>;
}) {
  const demoMode = !isSupabaseConfigured();
  const [session, params] = await Promise.all([
    getSessionInfo(),
    searchParams,
  ]);
  const accountDeleted = params.accountDeleted === "1";

  return (
    <div className="grid min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] lg:grid-cols-12">
      {/* Coluna Visual (Desktop) */}
      <aside className="relative hidden overflow-hidden border-r border-[var(--border-subtle)] bg-[#090d16] lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/editorial-clinic.jpg"
          alt="Recepção moderna de clínica e consultório"
          className="absolute inset-0 h-full w-full object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#090d16] via-[#090d16]/55 to-[#090d16]/40" />

        <div className="relative z-10 p-8">
          <Link href="/" className="inline-flex items-center gap-2.5 text-white">
            <BrandMark size="md" className="bg-white text-slate-950 ring-0" />
            <span className="text-base font-bold tracking-tight">AgendaFlow</span>
          </Link>
        </div>

        <div className="relative z-10 space-y-4 p-8 text-slate-100">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-300">
            Agenda Online para Empresas
          </p>
          <blockquote className="text-2xl font-semibold leading-snug tracking-tight text-white">
            Um dia tranquilo começa quando cada cliente tem o horário certo, sem
            confusão e sem encaixes duplicados.
          </blockquote>
          <div className="flex items-center gap-2 pt-2 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span>Dados protegidos · Acesso seguro · Conforme a LGPD</span>
          </div>
        </div>
      </aside>

      {/* Coluna de Acesso */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mb-6 flex w-full max-w-md items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar para o início
          </Link>
          <div className="flex items-center gap-2">
            {session.authenticated && <SignOutButton label="Sair" />}
            <ThemeToggle />
          </div>
        </div>

        <main id="main-content" className="w-full max-w-md">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex justify-center">
                <BrandWordmark subtitle={null} />
              </div>
              <CardTitle className="text-xl">Entrar no seu painel</CardTitle>
              <CardDescription>
                Acompanhe seus atendimentos, horários, equipe e aparência da sua
                página.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {accountDeleted && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-200"
                >
                  Sua conta e todos os seus dados foram excluídos com sucesso.
                </div>
              )}
              <LoginForm demoMode={demoMode} />
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
