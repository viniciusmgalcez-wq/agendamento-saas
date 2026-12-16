import Link from "next/link";
import {
  CalendarCheck,
  ShieldCheck,
  Lock,
  Clock,
  ArrowRight,
  Sparkles,
  ExternalLink,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-white via-slate-50 to-slate-100">
      <header className="border-b border-slate-200/80 bg-white/80 backdrop-blur-sm sticky top-0 z-20">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <Link href="/" className="flex items-center gap-2.5 font-semibold text-slate-900">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <CalendarCheck className="h-5 w-5" />
            </span>
            <span className="text-lg tracking-tight">AgendaFlow</span>
          </Link>

          <nav className="flex items-center gap-3">
            <Link href="/agendar/clinica-aurora">
              <Button variant="ghost" size="sm">
                Página Pública Demo
                <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="primary" size="sm">
                Acessar Painel
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-16 sm:py-24">
        <section className="mx-auto max-w-3xl text-center">
          <Badge variant="success" className="mb-5 px-3 py-1">
            <Sparkles className="mr-1.5 h-3.5 w-3.5" />
            Next.js App Router · Supabase RLS · PostgreSQL GiST
          </Badge>

          <h1 className="text-4xl font-bold tracking-tight text-slate-950 sm:text-5xl">
            Agendamento online multi-tenant com{" "}
            <span className="text-emerald-600">zero double-booking</span>
          </h1>

          <p className="mt-5 text-lg leading-relaxed text-slate-600">
            Cada profissional gerencia seus serviços, disponibilidade e agenda em um
            ambiente isolado por RLS, enquanto clientes reservam horários pela página
            pública SSR <code className="rounded bg-slate-200/70 px-1.5 py-0.5 text-sm">/agendar/[slug]</code>{" "}
            sem expor nenhum dado sensível.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
            <Link href="/agendar/clinica-aurora">
              <Button variant="primary" size="lg">
                Testar Agendamento Público
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="outline" size="lg">
                Entrar no Painel (Demo 1-clique)
              </Button>
            </Link>
          </div>
        </section>

        <section className="mt-20 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">Multi-tenant com RLS</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Isolamento direto no PostgreSQL: cada <code className="text-xs">owner_id</code>{" "}
              acessa apenas serviços, horários e agendamentos da própria organização.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Lock className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">RPC Zero-PII</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Visitantes anônimos nunca fazem SELECT em <code className="text-xs">appointments</code>.
              A função <code className="text-xs">get_busy_slots</code> retorna apenas intervalos ocupados.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <CalendarCheck className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">EXCLUDE USING gist</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Prevenção atômica de sobreposição no banco com{" "}
              <code className="text-xs">tstzrange(starts_at, ends_at)</code> — imune a
              race conditions simultâneas.
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <Clock className="h-5 w-5" />
              </div>
              <CardTitle className="text-base">UTC + Fuso Horário</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-slate-600">
              Todos os agendamentos são persistidos em UTC e convertidos para o fuso
              horário da organização com <code className="text-xs">date-fns</code> e testes unitários.
            </CardContent>
          </Card>
        </section>

        <footer className="mt-16 border-t border-slate-200 pt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <span>AgendaFlow — Conformidade LGPD (Lei nº 13.709/2018) & OWASP Security Headers</span>
          <Link href="/privacidade" className="font-medium text-emerald-700 hover:underline">
            Política de Privacidade (LGPD)
          </Link>
        </footer>
      </main>
    </div>
  );
}
