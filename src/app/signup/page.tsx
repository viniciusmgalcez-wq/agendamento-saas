import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandMark, BrandWordmark } from "@/components/brand-logo";
import { SignupForm } from "@/components/signup-form";
import { ThemeToggle } from "@/components/theme-toggle";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function SignupPage() {
  return (
    <div className="grid min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)] lg:grid-cols-12">
      {/* Editorial Brand Column (Desktop) */}
      <aside className="relative hidden overflow-hidden border-r border-[var(--border-subtle)] bg-[#090d16] lg:col-span-5 lg:flex lg:flex-col lg:justify-between">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/editorial-workspace.jpg"
          alt="Mesa minimalista de escritório corporativo em luz natural"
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
            Provisionamento Instantâneo
          </p>
          <blockquote className="text-2xl font-semibold leading-snug tracking-tight text-white">
            Sua organização multi-tenant, página pública e identidade visual no
            ar em menos de um minuto.
          </blockquote>
          <div className="flex items-center gap-2 pt-2 text-xs text-slate-300">
            <ShieldCheck className="h-4 w-4 text-emerald-300" aria-hidden="true" />
            <span>Zero-PII Público · OAuth 2.0 PKCE · White-Label</span>
          </div>
        </div>
      </aside>

      {/* Form Column */}
      <div className="flex flex-col items-center justify-center px-4 py-10 sm:px-8 lg:col-span-7">
        <div className="mb-6 flex w-full max-w-md items-center justify-between">
          <Link
            href="/login"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Voltar para o login
          </Link>
          <ThemeToggle />
        </div>

        <main id="main-content" className="w-full max-w-md">
          <Card>
            <CardHeader className="text-center">
              <div className="mx-auto mb-3 flex justify-center">
                <BrandWordmark subtitle={null} />
              </div>
              <CardTitle className="text-xl">Criar sua conta corporativa</CardTitle>
              <CardDescription>
                Sua organização multi-tenant e página pública são provisionadas na hora.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <SignupForm />
            </CardContent>
          </Card>
        </main>
      </div>
    </div>
  );
}
