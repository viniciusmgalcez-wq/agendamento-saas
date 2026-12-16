"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  Lock,
  ShieldCheck,
} from "lucide-react";
import type { DashboardData } from "@/lib/queries";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const SECURITY_CONTROLS = [
  {
    title: "Isolamento Multi-tenant (PostgreSQL RLS)",
    desc: "Todas as tabelas aplicam Row Level Security vinculada a owner_id = auth.uid().",
  },
  {
    title: "Consultas Públicas Zero-PII (SECURITY DEFINER)",
    desc: "Visitantes anônimos nunca fazem SELECT direto em appointments ou waitlist_entries.",
  },
  {
    title: "HTTP Security Headers (HSTS, CSP, X-Frame-Options)",
    desc: "CSP restritiva, HSTS preload, Permissions-Policy e frame-ancestors isolado para /embed.",
  },
  {
    title: "Proteção Anti-SSRF + Assinatura HMAC-SHA256",
    desc: "Webhooks bloqueiam redes privadas/loopback/cloud metadata e assinam payloads com timingSafeEqual.",
  },
  {
    title: "Rate Limiting & Sessão HttpOnly",
    desc: "Proteção sliding-window em reservas/waitlist e cookies de sessão HttpOnly SameSite=Lax.",
  },
  {
    title: "LGPD Art. 7º, 15, 16 e 18",
    desc: "Consentimento explícito versionado, exportação JSON, anonimização irreversível e expurgo automático após 365 dias.",
  },
];

export function LgpdPanel({ data }: { data: DashboardData }) {
  const handleExportOrgJson = () => {
    const payload = {
      schema: "agendaflow.lgpd.org-portability.v1",
      exported_at: new Date().toISOString(),
      organization: {
        id: data.organization.id,
        name: data.organization.name,
        slug: data.organization.slug,
        timezone: data.organization.timezone,
        plan: data.organization.plan,
      },
      staff_members: data.staffMembers,
      services: data.services,
      availability_rules: data.availabilityRules,
      availability_overrides: data.availabilityOverrides,
      appointments: data.appointments,
      waitlist_entries: data.waitlistEntries,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `lgpd-portabilidade-${data.organization.slug}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5 text-emerald-600" />
                Conformidade LGPD & Segurança Cibernética
              </CardTitle>
              <CardDescription>
                Controles técnicos ativos (Lei nº 13.709/2018 + OWASP Top 10).
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={handleExportOrgJson}>
                <Download className="h-4 w-4" />
                Exportar dados da organização (JSON)
              </Button>
              <Link href="/privacidade" target="_blank">
                <Button size="sm" variant="outline">
                  Política de Privacidade
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {SECURITY_CONTROLS.map((ctrl) => (
            <div
              key={ctrl.title}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {ctrl.title}
                  </p>
                  <Badge variant="success">Ativo</Badge>
                </div>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ctrl.desc}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4 text-emerald-600" />
            Política de Retenção Automática
          </CardTitle>
          <CardDescription>
            O Cron diário (<code className="text-xs">/api/cron/reminders</code>)
            executa <code className="text-xs">purge_expired_pii(365)</code> para
            anonimizar automaticamente dados pessoais de atendimentos encerrados há mais
            de 365 dias.
          </CardDescription>
        </CardHeader>
      </Card>
    </div>
  );
}
