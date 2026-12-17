import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { BrandWordmark } from "@/components/brand-logo";
import { SignOutButton } from "@/components/sign-out-button";
import { getSessionInfo } from "@/lib/auth-session";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";

export const dynamic = "force-dynamic";

export default async function PrivacyPolicyPage() {
  const session = await getSessionInfo();

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      <header className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="AgendaFlow — Página inicial">
            <BrandWordmark subtitle={null} />
          </Link>
          <div className="flex items-center gap-2.5">
            <ThemeToggle />
            {session.authenticated && (
              <>
                <Link href="/dashboard" className="hidden sm:inline-flex">
                  <Button variant="ghost" size="sm">
                    Painel
                  </Button>
                </Link>
                <SignOutButton label="Sair" hideLabelOnMobile />
              </>
            )}
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-10 space-y-6 sm:px-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-300 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Proteção de Dados (LGPD — Lei nº 13.709/2018)
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            Política de Privacidade e Segurança
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Explicamos de forma simples e transparente quais informações coletamos,
            como protegemos seus dados e como você pode controlá-los.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              1. Quais dados coletamos (apenas o essencial)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p>
              Pedimos somente o necessário para confirmar e organizar o seu
              atendimento:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Para clientes que agendam</strong>: nome completo, e-mail,
                telefone/WhatsApp (opcional) e observações que você quiser deixar.
              </li>
              <li>
                <strong>Para empresas e profissionais</strong>: e-mail de acesso,
                nome da empresa, lista de serviços e horários de atendimento.
              </li>
              <li>
                <strong>Cookies</strong>: usamos apenas cookies essenciais para
                manter sua conta conectada com segurança. Não exibimos anúncios nem
                vendemos seus dados.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              2. Para que usamos suas informações
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p>
              Seus dados são usados exclusivamente, com a sua autorização, para
              confirmar seu agendamento, enviar lembretes antes da consulta e
              permitir que você reagende ou cancele quando precisar.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3. Como protegemos seus dados
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Separação total entre empresas</strong>: cada clínica ou
                profissional só consegue visualizar os dados da própria agenda.
              </li>
              <li>
                <strong>Agenda pública sem expor clientes</strong>: quem acessa o
                link para agendar vê apenas os horários livres, nunca o nome ou
                contato de outras pessoas.
              </li>
              <li>
                <strong>Conexão criptografada</strong>: todas as informações trafegam
                com proteção HTTPS de ponta a ponta e registro de segurança para
                evitar acessos indevidos.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              4. Seus direitos sobre seus dados (LGPD)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm leading-relaxed text-[var(--text-secondary)]">
            <p>
              Pelo link exclusivo que você recebe ao confirmar um agendamento, você
              mesmo pode, a qualquer momento:
            </p>
            <ul className="list-disc pl-5 space-y-1.5">
              <li>
                <strong>Baixar uma cópia dos seus dados</strong>: tenha acesso a
                todas as informações ligadas ao seu agendamento em 1 clique.
              </li>
              <li>
                <strong>Apagar seus dados pessoais</strong>: remova de forma
                permanente seu nome, e-mail, telefone e observações.
              </li>
              <li>
                <strong>Limpeza automática após 1 ano</strong>: atendimentos
                encerrados ou cancelados há mais de 365 dias têm os dados pessoais
                apagados automaticamente.
              </li>
            </ul>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
