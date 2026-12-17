import Link from "next/link";
import {
  CalendarCheck,
  ShieldCheck,
  Lock,
  Users,
  Webhook,
  Clock,
  ArrowRight,
  Check,
  ExternalLink,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ThemeToggle } from "@/components/theme-toggle";

const FEATURES = [
  {
    icon: ShieldCheck,
    title: "Multi-tenant com RLS no PostgreSQL",
    desc: "Isolamento real de dados por organização direto no banco, pronto para escalar centenas de empresas com segurança.",
  },
  {
    icon: CalendarCheck,
    title: "Zero Double-Booking (GiST)",
    desc: "Constraint atômica por profissional impede conflitos de horário mesmo sob dezenas de reservas simultâneas.",
  },
  {
    icon: Users,
    title: "Equipes & Distribuição Round-Robin",
    desc: "Permita escolher o profissional ou distribua atendimentos automaticamente para quem tem menos carga na agenda.",
  },
  {
    icon: Lock,
    title: "Conformidade LGPD & Segurança OWASP",
    desc: "Consultas públicas Zero-PII, consentimento versionado, exportação JSON, anonimização em 1 clique, CSP, HSTS e anti-SSRF.",
  },
  {
    icon: Webhook,
    title: "Webhooks Assinados (HMAC-SHA256)",
    desc: "Integre com ERPs, CRMs, n8n ou WhatsApp com verificação criptográfica, logs de entrega e botão de teste.",
  },
  {
    icon: Clock,
    title: "Autoatendimento, .ics & Fila FIFO",
    desc: "Clientes baixam o convite .ics, reagendam ou cancelam sem login, e a lista de espera avisa o próximo automaticamente.",
  },
];

const PLANS = [
  {
    name: "Starter",
    price: "R$ 0",
    period: "/mês",
    desc: "Ideal para profissionais autônomos validarem a operação online.",
    highlight: false,
    cta: "Começar grátis",
    href: "/signup",
    items: [
      "1 profissional ativo",
      "Página pública SSR /agendar/sua-empresa",
      "Convite .ics e reagendamento atômico",
      "Conformidade LGPD nativa",
    ],
  },
  {
    name: "Business Pro",
    price: "R$ 149",
    period: "/mês",
    desc: "Para clínicas, escritórios e empresas com equipe e alto volume.",
    highlight: true,
    cta: "Testar Demo Agora",
    href: "/login",
    items: [
      "Profissionais ilimitados + Round-Robin",
      "Lista de espera inteligente (FIFO)",
      "Cobrança de sinal via Stripe + hold 15m",
      "Webhooks HMAC-SHA256 + Widget Embed",
      "Lembretes automáticos 24h (Cron)",
    ],
  },
  {
    name: "Enterprise",
    price: "Sob consulta",
    period: "",
    desc: "Infraestrutura dedicada, SLA contratual e integrações sob medida.",
    highlight: false,
    cta: "Ver Página Pública Demo",
    href: "/agendar/clinica-aurora",
    items: [
      "Domínio customizado + White-label",
      "Retenção LGPD personalizada & Audit Log",
      "SSO corporativo e suporte prioritário",
      "Onboarding técnico dedicado",
    ],
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-md dark:border-slate-800/80 dark:bg-slate-950/90">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-semibold text-slate-950 dark:text-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-xs">
              <CalendarCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="flex flex-col leading-none">
              <span className="text-base font-bold tracking-tight">AgendaFlow</span>
              <span className="text-[10px] font-medium uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                Enterprise SaaS
              </span>
            </div>
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex dark:text-slate-300"
          >
            <a href="#recursos" className="hover:text-slate-950 dark:hover:text-white">
              Recursos
            </a>
            <a href="#planos" className="hover:text-slate-950 dark:hover:text-white">
              Planos B2B
            </a>
            <Link href="/privacidade" className="hover:text-slate-950 dark:hover:text-white">
              LGPD & Segurança
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/agendar/clinica-aurora" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Demo Pública
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
            <Link href="/login">
              <Button variant="primary" size="sm">
                Acessar Painel
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero B2B */}
        <section className="relative overflow-hidden border-b border-slate-200/80 bg-gradient-to-b from-white to-slate-50 dark:border-slate-800/80 dark:from-slate-900 dark:to-slate-950">
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="mx-auto max-w-3xl text-center">
              <Badge variant="success" className="mb-5 gap-1.5 px-3 py-1 text-center">
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Plataforma Multi-tenant · LGPD &amp; ISO 27001</span>
              </Badge>

              <h1 className="text-3xl font-bold tracking-tight text-slate-950 sm:text-5xl dark:text-white">
                Agendamento corporativo com{" "}
                <span className="text-emerald-600 dark:text-emerald-400">
                  precisão bancária
                </span>{" "}
                e zero conflitos
              </h1>

              <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-300">
                Venda e opere agendas online para clínicas, consultorias e equipes
                comerciais. Isolamento multi-tenant no banco, distribuição Round-Robin,
                sinal via Stripe, webhooks assinados e conformidade LGPD nativa.
              </p>

              <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    Testar Painel Demo (1 clique)
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/agendar/clinica-aurora" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    Ver Experiência do Cliente
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* Enterprise KPI Strip */}
            <div className="mx-auto mt-14 grid max-w-4xl grid-cols-1 gap-4 sm:grid-cols-3">
              {[
                { value: "0%", label: "Double-booking (PostgreSQL GiST)" },
                { value: "100%", label: "Isolamento Multi-tenant (RLS)" },
                { value: "LGPD", label: "Portabilidade JSON & Anonimização" },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-xl border border-slate-200 bg-white/90 px-5 py-4 text-center shadow-xs dark:border-slate-800 dark:bg-slate-900/80"
                >
                  <p className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-600 dark:text-slate-400">
                    {stat.label}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Corporate Features */}
        <section
          id="recursos"
          aria-labelledby="recursos-heading"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="mx-auto max-w-2xl text-center">
            <h2
              id="recursos-heading"
              className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
            >
              Arquitetura pensada para escala corporativa
            </h2>
            <p className="mt-3 text-sm text-slate-600 sm:text-base dark:text-slate-400">
              Cada módulo foi projetado com foco em confiabilidade, segurança de dados e
              conversão de clientes.
            </p>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, desc }) => (
              <Card key={title} className="transition-shadow hover:shadow-md">
                <CardHeader>
                  <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <CardTitle className="text-base">{title}</CardTitle>
                </CardHeader>
                <CardContent className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {desc}
                </CardContent>
              </Card>
            ))}
          </div>
        </section>

        {/* B2B Pricing */}
        <section
          id="planos"
          aria-labelledby="planos-heading"
          className="border-t border-slate-200/80 bg-white py-16 sm:py-20 dark:border-slate-800/80 dark:bg-slate-900/40"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2
                id="planos-heading"
                className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl dark:text-white"
              >
                Planos transparentes para empresas
              </h2>
              <p className="mt-3 text-sm text-slate-600 sm:text-base dark:text-slate-400">
                Comece hoje mesmo sem cartão de crédito e escale conforme sua equipe cresce.
              </p>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <Card
                  key={plan.name}
                  className={
                    plan.highlight
                      ? "relative flex flex-col border-emerald-500 ring-1 ring-emerald-500 dark:border-emerald-400 dark:ring-emerald-400"
                      : "flex flex-col"
                  }
                >
                  <CardHeader>
                    <div className="flex items-center justify-between gap-2">
                      <CardTitle>{plan.name}</CardTitle>
                      {plan.highlight && <Badge variant="success">Mais escolhido</Badge>}
                    </div>
                    <CardDescription>{plan.desc}</CardDescription>
                    <div className="pt-3">
                      <span className="text-3xl font-bold text-slate-950 dark:text-white">
                        {plan.price}
                      </span>
                      <span className="text-sm text-slate-500 dark:text-slate-400">
                        {plan.period}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-6">
                    <ul className="space-y-2.5 text-sm text-slate-600 dark:text-slate-300">
                      {plan.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                            aria-hidden="true"
                          />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <Link href={plan.href} className="mt-auto block">
                      <Button
                        variant={plan.highlight ? "primary" : "outline"}
                        className="w-full"
                      >
                        {plan.cta}
                      </Button>
                    </Link>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-950">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-slate-500 sm:flex-row sm:px-6 dark:text-slate-400">
          <span>
            © {new Date().getFullYear()} AgendaFlow Enterprise · LGPD (Lei nº 13.709/2018) & OWASP Security
          </span>
          <div className="flex items-center gap-5">
            <Link href="/privacidade" className="hover:text-emerald-600 dark:hover:text-emerald-400">
              Política de Privacidade
            </Link>
            <Link href="/login" className="hover:text-emerald-600 dark:hover:text-emerald-400">
              Painel
            </Link>
            <Link href="/signup" className="hover:text-emerald-600 dark:hover:text-emerald-400">
              Criar Conta
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
