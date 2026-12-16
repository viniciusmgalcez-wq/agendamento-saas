import Link from "next/link";
import { ArrowLeft, CalendarCheck, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ThemeToggle } from "@/components/theme-toggle";

export default function PrivacyPolicyPage() {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2 font-semibold text-slate-900 dark:text-white"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white">
              <CalendarCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <span>AgendaFlow</span>
          </Link>
          <div className="flex items-center gap-3">
            <ThemeToggle />
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-10 space-y-6 sm:px-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Conformidade LGPD — Lei nº 13.709/2018 · Versão 1.0
          </div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-white">
            Política de Privacidade e Segurança de Dados
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Transparência total sobre como coletamos, protegemos e permitimos o
            controle dos seus dados pessoais no AgendaFlow.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              1. Dados Coletados e Princípio da Minimização (Art. 6º, III)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>
              Coletamos exclusivamente os dados estritamente necessários para a
              prestação do serviço de agendamento:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Clientes (titulares)</strong>: nome completo, e-mail,
                telefone/WhatsApp (opcional) e observações do atendimento (opcional).
              </li>
              <li>
                <strong>Profissionais / Organizações</strong>: e-mail de acesso, nome da
                organização, serviços, horários e configurações de agenda.
              </li>
              <li>
                <strong>Cookies</strong>: utilizamos exclusivamente cookies técnicos
                essenciais de sessão (<code className="text-xs">HttpOnly</code>,{" "}
                <code className="text-xs">SameSite=Lax</code>). Não utilizamos cookies de
                rastreamento publicitário de terceiros.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              2. Finalidade e Base Legal (Art. 7º)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>
              Os dados são tratados com base no <strong>consentimento explícito</strong>{" "}
              (Art. 7º, I — registrado com timestamp e versão da política) e na{" "}
              <strong>execução de contrato / procedimentos preliminares</strong> (Art.
              7º, V) exclusivamente para confirmar, lembrar, reagendar ou cancelar o
              atendimento escolhido.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              3. Medidas Técnicas de Segurança Cibernética (Art. 46)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Isolamento Multi-tenant (PostgreSQL RLS)</strong>: cada
                organização acessa exclusivamente os próprios registros no nível do banco
                de dados.
              </li>
              <li>
                <strong>Consultas Públicas Zero-PII</strong>: páginas públicas nunca
                consultam a tabela de agendamentos; apenas intervalos livres/ocupados são
                retornados via RPCs <code className="text-xs">SECURITY DEFINER</code>.
              </li>
              <li>
                <strong>Criptografia e Cabeçalhos HTTP</strong>: tráfego 100% HTTPS com
                HSTS, CSP restritiva, proteção anti-clickjacking, rate limiting e
                bloqueio anti-SSRF em webhooks (assinados com HMAC-SHA256).
              </li>
              <li>
                <strong>Audit Log</strong>: toda criação, reagendamento, cancelamento e
                anonimização é registrada automaticamente para rastreabilidade.
              </li>
            </ul>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              4. Retenção e Direitos do Titular (Art. 15, 16 e 18)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm text-slate-600">
            <p>
              Através do link seguro recebido após o agendamento (
              <code className="text-xs">/agendamento/[token]</code>), você pode exercer
              seus direitos diretamente em autoatendimento:
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong>Acesso e Portabilidade (Art. 18, II e V)</strong>: exportar todos
                os seus dados pessoais em formato estruturado JSON.
              </li>
              <li>
                <strong>Anonimização / Eliminação (Art. 18, IV e VI)</strong>: solicitar
                a anonimização irreversível de nome, e-mail, telefone e observações em 1
                clique.
              </li>
              <li>
                <strong>Expurgo Automático (Retenção de 365 dias)</strong>: agendamentos
                concluídos ou cancelados há mais de 365 dias têm seus dados pessoais
                anonimizados automaticamente pela rotina agendada.
              </li>
            </ul>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
