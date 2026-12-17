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
  Palette,
} from "lucide-react";
import { BrandWordmark } from "@/components/brand-logo";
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
    icon: Palette,
    title: "Design Tokens & White-Label",
    desc: "Paletas calibradas para claro e escuro (WCAG AA), tipografia personalizável, logo própria e widget embed.",
  },
  {
    icon: Lock,
    title: "Conformidade LGPD & ISO 27001",
    desc: "Consultas públicas Zero-PII, OAuth 2.0 PKCE, audit log imutável WORM, exportação JSON e anonimização em 1 clique.",
  },
  {
    icon: Webhook,
    title: "Webhooks HMAC & Fila FIFO",
    desc: "Integre com ERPs, CRMs ou WhatsApp com assinatura criptográfica, convite .ics e lista de espera automática.",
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
      "White-Label: paleta, tipografia e logo",
      "Lista de espera inteligente (FIFO)",
      "Cobrança de sinal via Stripe + hold 15m",
      "Webhooks HMAC-SHA256 + Widget Embed",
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
      "Domínio customizado + remoção da marca",
      "Retenção LGPD personalizada & Audit Log",
      "SSO corporativo (Google / SAML)",
      "Onboarding técnico dedicado",
    ],
  },
];

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Corporate Header */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="AgendaFlow — Página inicial">
            <BrandWordmark subtitle="Scheduling OS" />
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--text-secondary)] md:flex"
          >
            <a href="#produto" className="hover:text-[var(--text-primary)]">
              Produto
            </a>
            <a href="#recursos" className="hover:text-[var(--text-primary)]">
              Arquitetura
            </a>
            <a href="#planos" className="hover:text-[var(--text-primary)]">
              Planos B2B
            </a>
            <Link href="/privacidade" className="hover:text-[var(--text-primary)]">
              LGPD &amp; Segurança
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
        {/* Swiss-Editorial Asymmetric Hero */}
        <section className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--brand-primary)]" />
                Multi-tenant PostgreSQL · LGPD &amp; ISO 27001
              </div>

              <h1 className="text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--text-primary)] sm:text-5xl">
                Agendamento corporativo com precisão bancária.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
                Desenvolvido para clínicas, consultorias e equipes B2B que exigem
                zero conflitos de horário, marca White-Label impecável em tema
                claro ou escuro e governança real de dados.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    Testar Painel Demo (1 clique)
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/agendar/clinica-aurora" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    Ver Agenda Pública
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
              </div>

              {/* Minimalist Metric Row */}
              <div className="grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-6">
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    0%
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Double-booking (GiST)
                  </p>
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    WCAG AA
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Tokens Claro &amp; Escuro
                  </p>
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    100%
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Isolamento RLS
                  </p>
                </div>
              </div>
            </div>

            {/* Editorial Photography Frame */}
            <div className="lg:col-span-6">
              <figure className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] shadow-sm">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/editorial-workspace.jpg"
                    alt="Mesa minimalista de escritório executivo com luz natural"
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-3.5 text-xs text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    AgendaFlow Scheduling OS
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
                    UTC no banco · Fuso local no cliente
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Editorial Brand & Real Product Showcase */}
        <section
          id="produto"
          aria-labelledby="produto-heading"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-primary)]">
              Identidade &amp; Operação
            </p>
            <h2
              id="produto-heading"
              className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-3xl"
            >
              Sofisticação visual que se adapta à marca de cada empresa
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
              Sem cara de template genérico: seus clientes navegam em um ambiente
              sóbrio, acessível e personalizável com a paleta e a tipografia da sua
              organização.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            {/* Editorial Card 1: Clinics & Consultancies */}
            <article className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-subtle)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/editorial-clinic.jpg"
                  alt="Recepção arquitetônica moderna para clínicas e escritórios corporativos"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  01 · Recepção Digital
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">
                  Da primeira reserva ao lembrete automático
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  Página pública SSR em <code className="text-xs">/agendar/sua-empresa</code> com
                  intervalos de almoço, distribuição Round-Robin entre profissionais,
                  convite .ics e autoatendimento sem senha.
                </p>
              </div>
            </article>

            {/* Editorial Card 2: Design Tokens & White-Label */}
            <article className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-subtle)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/brand-kit-still-life.jpg"
                  alt="Amostras táteis de cores e materiais editoriais da marca"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  02 · Sistema de Design Tokens
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">
                  7 paletas + 4 tipografias com contraste WCAG AA garantido
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  Cada cor de marca possui pares calibrados para tema claro e escuro,
                  garantindo leitura cristalina em textos, botões e badges — pronto
                  para revenda White-Label.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Corporate Features */}
        <section
          id="recursos"
          aria-labelledby="recursos-heading"
          className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2
                id="recursos-heading"
                className="text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-3xl"
              >
                Arquitetura pensada para escala corporativa
              </h2>
              <p className="mt-3 text-sm text-[var(--text-muted)] sm:text-base">
                Cada módulo foi projetado com foco em confiabilidade, segurança de
                dados e conversão de clientes.
              </p>
            </div>

            <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map(({ icon: Icon, title, desc }) => (
                <Card key={title} className="transition-shadow hover:shadow-md">
                  <CardHeader>
                    <div
                      className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg border"
                      style={{
                        backgroundColor: "var(--brand-soft-bg)",
                        color: "var(--brand-soft-text)",
                        borderColor: "var(--brand-border)",
                      }}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <CardTitle className="text-base">{title}</CardTitle>
                  </CardHeader>
                  <CardContent className="text-sm leading-relaxed text-[var(--text-muted)]">
                    {desc}
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* B2B Pricing */}
        <section
          id="planos"
          aria-labelledby="planos-heading"
          className="border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] py-16 sm:py-20"
        >
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <div className="mx-auto max-w-2xl text-center">
              <h2
                id="planos-heading"
                className="text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-3xl"
              >
                Planos transparentes para empresas
              </h2>
              <p className="mt-3 text-sm text-[var(--text-muted)] sm:text-base">
                Comece hoje mesmo sem cartão de crédito e escale conforme sua equipe
                cresce.
              </p>
            </div>

            <div className="mt-12 grid gap-6 lg:grid-cols-3">
              {PLANS.map((plan) => (
                <Card
                  key={plan.name}
                  className={
                    plan.highlight
                      ? "relative flex flex-col border-[var(--brand-primary)] ring-1 ring-[var(--brand-primary)]"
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
                      <span className="text-3xl font-bold text-[var(--text-primary)]">
                        {plan.price}
                      </span>
                      <span className="text-sm text-[var(--text-muted)]">
                        {plan.period}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-6">
                    <ul className="space-y-2.5 text-sm text-[var(--text-secondary)]">
                      {plan.items.map((item) => (
                        <li key={item} className="flex items-start gap-2">
                          <Check
                            className="mt-0.5 h-4 w-4 shrink-0 text-[var(--brand-primary)]"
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

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--surface-card)]">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 py-8 text-xs text-[var(--text-muted)] sm:flex-row sm:px-6">
          <span>
            © {new Date().getFullYear()} AgendaFlow · LGPD (Lei nº 13.709/2018) &amp;
            ISO 27001
          </span>
          <div className="flex items-center gap-5">
            <Link href="/privacidade" className="hover:text-[var(--text-primary)]">
              Política de Privacidade
            </Link>
            <Link href="/login" className="hover:text-[var(--text-primary)]">
              Painel
            </Link>
            <Link href="/signup" className="hover:text-[var(--text-primary)]">
              Criar Conta
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
