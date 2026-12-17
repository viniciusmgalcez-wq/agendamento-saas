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
import { DeleteAccountSection } from "@/components/delete-account-section";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const PRIVACY_PROTECTIONS = [
  {
    tag: "Separação de dados",
    title: "Acesso exclusivo da sua empresa",
    desc: "Seus clientes, serviços e horários ficam isolados: nenhuma outra empresa consegue ver ou alterar sua agenda.",
  },
  {
    tag: "Login seguro",
    title: "Entrada protegida com Google ou senha",
    desc: "Sessões protegidas para impedir invasões e manter o acesso da sua conta sempre seguro.",
  },
  {
    tag: "Auditoria",
    title: "Registro permanente de acessos",
    desc: "Entradas na conta e ações importantes ficam registradas sem possibilidade de adulteração.",
  },
  {
    tag: "Proteção na internet",
    title: "Conexão criptografada de ponta a ponta",
    desc: "Todos os dados trafegam com cadeado de segurança (HTTPS) e bloqueio contra ataques automáticos.",
  },
  {
    tag: "Privacidade na agenda",
    title: "Consentimento claro e sigilo de clientes",
    desc: "Quem entra no seu link vê só os horários livres — nunca vê nome, e-mail ou telefone de outros clientes.",
  },
  {
    tag: "Direitos LGPD",
    title: "Cópia, exclusão e limpeza automática",
    desc: "Clientes podem baixar ou apagar seus dados em 1 clique, e atendimentos com mais de 1 ano são limpos automaticamente.",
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
    a.download = `copia-dados-lgpd-${data.organization.slug}.json`;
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
                <ShieldCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                Privacidade, Segurança e LGPD
              </CardTitle>
              <CardDescription>
                Proteções ativas na sua conta para manter os dados dos seus clientes
                sempre seguros e em dia com a lei.
              </CardDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="primary" onClick={handleExportOrgJson}>
                <Download className="h-4 w-4" aria-hidden="true" />
                Baixar cópia dos dados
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
          {PRIVACY_PROTECTIONS.map((ctrl) => (
            <div
              key={ctrl.tag}
              className="flex items-start gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-4"
            >
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{ctrl.tag}</Badge>
                  <Badge variant="success">Ativo</Badge>
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[var(--text-primary)]">
                  {ctrl.title}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                  {ctrl.desc}
                </p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileCheck2 className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            Registro de Acessos e Segurança
          </CardTitle>
          <CardDescription>
            Histórico protegido de entradas na conta e ações de privacidade realizadas recentemente.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {data.securityAuditLogs.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-muted)]">
              Nenhum evento de segurança registrado ainda.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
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
                      {log.event_category === "auth"
                        ? "Acesso"
                        : log.event_category === "data_privacy"
                        ? "Privacidade"
                        : "Segurança"}
                    </Badge>
                    <span className="text-xs font-medium text-[var(--text-primary)]">
                      {log.action.replaceAll("_", " ")}
                    </span>
                  </div>
                  <span className="text-xs text-[var(--text-muted)]">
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
            <Lock className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
            Limpeza Automática de Dados Antigos
          </CardTitle>
          <CardDescription>
            Atendimentos concluídos ou cancelados há mais de 365 dias têm os dados
            pessoais dos clientes apagados automaticamente, conforme recomendado pela LGPD.
          </CardDescription>
        </CardHeader>
      </Card>

      <DeleteAccountSection
        organizationName={data.organization.name}
        userEmail={data.userEmail}
      />
    </div>
  );
}
