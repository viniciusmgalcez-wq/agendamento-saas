import Link from "next/link";
import {
  CalendarCheck,
  ShieldCheck,
  Lock,
  Users,
  BellRing,
  Clock,
  ArrowRight,
  Check,
  ExternalLink,
  Palette,
} from "lucide-react";
import { BrandWordmark } from "@/components/brand-logo";
import { SignOutButton } from "@/components/sign-out-button";
import { getSessionInfo } from "@/lib/auth-session";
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
    icon: CalendarCheck,
    title: "Nunca marca dois clientes juntos",
    desc: "Mesmo se duas pessoas tentarem reservar o mesmo horário no mesmo segundo, o sistema bloqueia automaticamente e evita encaixes indesejados.",
  },
  {
    icon: Users,
    title: "Agenda para toda a sua equipe",
    desc: "Deixe o cliente escolher o profissional preferido ou deixe o sistema dividir os atendimentos igualmente entre quem está livre.",
  },
  {
    icon: Palette,
    title: "Com as cores e a cara da sua empresa",
    desc: "Personalize cores, tipo de letra, logotipo e avisos no topo da página. Tudo fácil de ler tanto no tema claro quanto no escuro.",
  },
  {
    icon: Clock,
    title: "Reagendamento fácil e fila de espera",
    desc: "O cliente pode adicionar à agenda do celular, trocar o horário ou cancelar sozinho. Se surgir uma vaga, a lista de espera avisa o próximo da fila.",
  },
  {
    icon: ShieldCheck,
    title: "Dados 100% separados e protegidos",
    desc: "Cada empresa acessa somente a própria agenda e os próprios clientes, seguindo as regras da LGPD (Lei Geral de Proteção de Dados).",
  },
  {
    icon: BellRing,
    title: "Lembretes, sinal e integrações",
    desc: "Envie lembretes automáticos antes da consulta, cobre um sinal para reduzir faltas e conecte sua agenda ao WhatsApp ou sistema da empresa.",
  },
];

const PLANS = [
  {
    name: "Comece Grátis",
    price: "R$ 0",
    period: "/mês",
    desc: "Ideal para profissionais autônomos organizarem seus atendimentos.",
    highlight: false,
    cta: "Criar conta grátis",
    href: "/signup",
    items: [
      "1 profissional ativo",
      "Link exclusivo para enviar no WhatsApp e Instagram",
      "Cliente agenda, reagenda ou cancela sozinho",
      "Proteção de dados conforme a LGPD",
    ],
  },
  {
    name: "Profissional & Equipe",
    price: "R$ 149",
    period: "/mês",
    desc: "Para clínicas, salões, escritórios e empresas com vários profissionais.",
    highlight: true,
    cta: "Testar agora (1 clique)",
    href: "/login",
    items: [
      "Profissionais ilimitados com divisão automática de agenda",
      "Personalização completa com sua logo, cores e fonte",
      "Lista de espera automática para dias lotados",
      "Cobrança de sinal online para evitar faltas",
      "Coloque a agenda direto no seu site + QR Code",
    ],
  },
  {
    name: "Sob Medida",
    price: "Sob consulta",
    period: "",
    desc: "Para redes de clínicas e operações maiores com necessidades específicas.",
    highlight: false,
    cta: "Ver exemplo de agenda",
    href: "/agendar/clinica-aurora",
    items: [
      "Endereço com o domínio da sua empresa",
      "Remoção total da marca AgendaFlow",
      "Acesso facilitado com conta Google corporativa",
      "Acompanhamento dedicado na implantação",
    ],
  },
];

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const session = await getSessionInfo();

  return (
    <div className="min-h-screen bg-[var(--surface-canvas)] text-[var(--text-primary)]">
      {/* Cabeçalho */}
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--surface-card)]/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
          <Link href="/" aria-label="AgendaFlow — Página inicial">
            <BrandWordmark subtitle="Agendamento Online" />
          </Link>

          <nav
            aria-label="Navegação principal"
            className="hidden items-center gap-7 text-sm font-medium text-[var(--text-secondary)] md:flex"
          >
            <a href="#produto" className="hover:text-[var(--text-primary)]">
              Como funciona
            </a>
            <a href="#recursos" className="hover:text-[var(--text-primary)]">
              Benefícios
            </a>
            <a href="#planos" className="hover:text-[var(--text-primary)]">
              Planos
            </a>
            <Link href="/privacidade" className="hover:text-[var(--text-primary)]">
              Privacidade
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/agendar/clinica-aurora" className="hidden sm:inline-flex">
              <Button variant="ghost" size="sm">
                Ver Agenda Exemplo
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
            {session.authenticated ? (
              <>
                <Link href="/dashboard">
                  <Button variant="primary" size="sm">
                    Meu Painel
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <SignOutButton label="Sair" hideLabelOnMobile />
              </>
            ) : (
              <Link href="/login">
                <Button variant="primary" size="sm">
                  Entrar
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
            )}
          </div>
        </div>
      </header>

      <main id="main-content">
        {/* Hero */}
        <section className="border-b border-[var(--border-subtle)] bg-[var(--surface-card)]">
          <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:py-20">
            <div className="space-y-6 lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-canvas)] px-3 py-1 text-xs font-medium text-[var(--text-secondary)]">
                <span className="h-2 w-2 rounded-full bg-[var(--brand-primary)]" />
                Agendamento online simples · Seguro pela LGPD
              </div>

              <h1 className="text-3xl font-bold leading-[1.1] tracking-[-0.03em] text-[var(--text-primary)] sm:text-5xl">
                Sua agenda organizada, sem horários duplicados.
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-[var(--text-muted)] sm:text-lg">
                Envie um link para seus clientes escolherem o melhor horário pelo
                celular. Ideal para clínicas, consultórios, escritórios e
                prestadores de serviço que querem atender melhor sem perder tempo no
                WhatsApp.
              </p>

              <div className="flex flex-col gap-3 pt-1 sm:flex-row">
                <Link href="/login" className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto">
                    Testar Painel Grátis (1 clique)
                    <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
                <Link href="/agendar/clinica-aurora" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto">
                    Ver como o cliente agenda
                    <ExternalLink className="h-4 w-4 shrink-0" aria-hidden="true" />
                  </Button>
                </Link>
              </div>

              {/* Resumo de garantias */}
              <div className="grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-6">
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    Zero
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Horários duplicados
                  </p>
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    24h
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Agenda aberta no celular
                  </p>
                </div>
                <div>
                  <p className="text-xl font-bold tracking-tight text-[var(--text-primary)] sm:text-2xl">
                    100%
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    Dados protegidos (LGPD)
                  </p>
                </div>
              </div>
            </div>

            {/* Fotografia editorial */}
            <div className="lg:col-span-6">
              <figure className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)] shadow-sm">
                <div className="aspect-[16/10] w-full overflow-hidden">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/editorial-workspace.jpg"
                    alt="Mesa minimalista de escritório com luz natural"
                    className="h-full w-full object-cover"
                  />
                </div>
                <figcaption className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--surface-card)] px-5 py-3.5 text-xs text-[var(--text-muted)]">
                  <span className="font-medium text-[var(--text-secondary)]">
                    AgendaFlow para Empresas
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
                    Horários sempre certos no seu fuso
                  </span>
                </figcaption>
              </figure>
            </div>
          </div>
        </section>

        {/* Como funciona na prática */}
        <section
          id="produto"
          aria-labelledby="produto-heading"
          className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--brand-primary)]">
              Simples para você e para o seu cliente
            </p>
            <h2
              id="produto-heading"
              className="mt-2 text-2xl font-bold tracking-[-0.02em] text-[var(--text-primary)] sm:text-3xl"
            >
              Uma página de agendamento elegante com a cara do seu negócio
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[var(--text-muted)] sm:text-base">
              Seus clientes não precisam baixar aplicativo nem criar senha: basta
              clicar no link, escolher o serviço, selecionar o horário e confirmar.
            </p>
          </div>

          <div className="mt-10 grid gap-6 lg:grid-cols-12">
            <article className="overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] lg:col-span-6">
              <div className="aspect-[16/10] w-full overflow-hidden border-b border-[var(--border-subtle)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/brand/editorial-clinic.jpg"
                  alt="Recepção acolhedora e moderna de clínica ou consultório"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="p-6">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                  01 · Atendimento sem fila no WhatsApp
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">
                  Da marcação ao lembrete automático
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  Configure seu expediente, intervalo de almoço e feriados uma única
                  vez. O sistema mostra só os horários livres e envia a confirmação
                  na hora.
                </p>
              </div>
            </article>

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
                  02 · Do seu jeito
                </p>
                <h3 className="mt-1.5 text-lg font-bold text-[var(--text-primary)]">
                  Suas cores, sua logo e leitura confortável
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
                  Escolha entre 7 paletas de cores e 4 estilos de letra. Todas são
                  ajustadas automaticamente para ficar nítidas no modo claro e no
                  modo escuro.
                </p>
              </div>
            </article>
          </div>
        </section>

        {/* Benefícios */}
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
                Tudo o que você precisa para organizar seus atendimentos
              </h2>
              <p className="mt-3 text-sm text-[var(--text-muted)] sm:text-base">
                Pensado para reduzir faltas, economizar tempo da recepção e passar
                mais profissionalismo aos seus clientes.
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

        {/* Planos */}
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
                Planos simples e transparentes
              </h2>
              <p className="mt-3 text-sm text-[var(--text-muted)] sm:text-base">
                Comece hoje mesmo sem cartão de crédito e evolua conforme a sua
                agenda cresce.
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
          <span className="inline-flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
            © {new Date().getFullYear()} AgendaFlow · Dados protegidos conforme a LGPD
          </span>
          <div className="flex items-center gap-5">
            <Link href="/privacidade" className="hover:text-[var(--text-primary)]">
              Política de Privacidade
            </Link>
            <Link href="/login" className="hover:text-[var(--text-primary)]">
              Entrar no Painel
            </Link>
            <Link href="/signup" className="hover:text-[var(--text-primary)]">
              Criar Conta Grátis
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
