"use client";

import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileCheck2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import type { DashboardData } from "@/lib/queries";
import { formatInTimezone } from "@/lib/slots";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ISO_LGPD_CONTROLS = [
  {
    code: "ISO A.5.15 / A.8.3",
    title: "Controle de Acesso & RLS Multi-tenant",
    desc: "Isolamento de dados por organização diretamente no PostgreSQL (Row Level Security).",
  },
  {
    code: "ISO A.8.5",
    title: "Autenticação Segura (Google OAuth 2.0 PKCE)",
    desc: "SSO com Google via PKCE, sessões em cookies HttpOnly SameSite=Lax e proteção anti-Open Redirect.",
  },
  {
    code: "ISO A.8.15",
    title: "Trilha de Auditoria Imutável (WORM)",
    desc: "Tabela security_audit_logs protegida por trigger contra UPDATE/DELETE com IP anonimizado por SHA-256.",
  },
  {
    code: "ISO A.8.20 / A.8.24",
    title: "Criptografia & Hardening HTTP (OWASP)",
    desc: "HSTS Preload, CSP restritiva, anti-SSRF em webhooks e assinatura HMAC-SHA256 em tempo constante.",
  },
  {
    code: "LGPD Art. 7º / 8º",
    title: "Consentimento Explícito & Zero-PII",
    desc: "Consentimento versionado em reservas/waitlist e consultas públicas sem exposição de PII.",
  },
  {
    code: "LGPD Art. 15 / 18",
    title: "Portabilidade JSON, Anonimização & Expurgo",
    desc: "Exportação JSON e anonimização irreversível pelo titular + expurgo automático após 365 dias.",
  },
];

export function LgpdPanel({ data }: { data: DashboardData }) {
  const handleExportOrgJson = () => {
    const payload = {
      schema: "agendaflow.lgpd.org-portability.v1",
      standards: ["LGPD Lei 13.709/2018", "ISO/IEC 27001:2022"],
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
    a.download = `lgpd-iso27001-portabilidade-${data.organization.slug}.json`;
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
                <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                Conformidade ISO/IEC 27001:2022 & LGPD
              </CardTitle>
              <CardDescription>
                Matriz de controles técnicos ativos (Anexo A ISO 27001 + Lei nº 13.709/2018 + OWASP).
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={handleExportOrgJson}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Exportar dados (JSON)
              </Button>
              <Link href="/privacidade" target="_blank">
                <Button size="sm" variant="outline">
                  Política de Privacidade
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </Link>
            </div>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {ISO_LGPD_CONTROLS.map((ctrl) => (
            <div
              key={ctrl.code}
              className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/60"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{ctrl.code}</Badge>
                  <Badge variant="success">Ativo</Badge>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {ctrl.title}
                </p>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                  {ctrl.desc}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Immutable Security Audit Logs (ISO 27001 A.8.15) */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileCheck2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            Logs de Auditoria de Segurança (WORM — ISO 27001 A.8.15)
          </CardTitle>
          <CardDescription>
            Registros imutáveis (append-only) de autenticação Google/E-mail, provisionamento e privacidade com IP anonimizado por SHA-256.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.securityAuditLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Nenhum evento de auditoria registrado ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.securityAuditLogs.map((log) => (
                <div
                  key={log.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge
                      variant={
                        log.severity === "critical"
                          ? "destructive"
                          : log.severity === "warning"
                          ? "warning"
                          : "secondary"
                      }
                    >
                      {log.event_category}
                    </Badge>
                    <code className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {log.action}
                    </code>
                    {log.ip_hash && (
                      <span className="font-mono text-[11px] text-slate-400">
                        ip#{log.ip_hash}
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-400">
                    {formatInTimezone(log.created_at, data.organization.timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Lock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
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
