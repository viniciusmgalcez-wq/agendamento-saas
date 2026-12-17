"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowUp,
  Briefcase,
  CalendarCheck,
  CalendarOff,
  ChevronDown,
  Clock,
  Eye,
  EyeOff,
  History,
  Loader2,
  LogOut,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  PinOff,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Users,
  Webhook,
  X,
} from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { updateSidebarConfigAction } from "@/app/actions/dashboard";
import { BrandMark } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_SIDEBAR_CONFIG,
  MAX_PINNED_ITEMS,
  PRO_TAB_IDS,
  getItemsGroupedForCustomization,
  moveSidebarItemWithinGroup,
  normalizeSidebarConfig,
  resolveSidebarSections,
  toggleCollapsedGroup,
  toggleHiddenItem,
  togglePinnedItem,
  type ResolvedSidebarItem,
  type SidebarBadge,
} from "@/lib/sidebar";
import { cn } from "@/lib/utils";
import type {
  DashboardTabId,
  OrganizationSidebarConfig,
  OrganizationThemeConfig,
  PlanType,
  SidebarGroupId,
} from "@/types/database";

const TAB_ICONS: Record<DashboardTabId, LucideIcon> = {
  appointments: CalendarCheck,
  waitlist: Users,
  staff: UserCheck,
  services: Briefcase,
  availability: Clock,
  overrides: CalendarOff,
  branding: Palette,
  webhooks: Webhook,
  history: History,
  share: QrCode,
  lgpd: ShieldCheck,
  settings: Settings,
};

interface DashboardSidebarProps {
  organizationId: string;
  organizationName: string;
  plan: PlanType;
  userEmail: string;
  brandConfig: OrganizationThemeConfig;
  initialConfig?: OrganizationSidebarConfig | null;
  activeTab: DashboardTabId;
  badges: Partial<Record<DashboardTabId, SidebarBadge>>;
  mobileNavOpen: boolean;
  onCloseMobileNav: () => void;
  onSelectTab: (tab: DashboardTabId) => void;
  onFeedback?: (feedback: { type: "ok" | "err"; text: string }) => void;
}

function getBadgeClasses(tone: SidebarBadge["tone"], isActive: boolean): string {
  if (isActive) {
    return "bg-[var(--brand-primary)] text-[var(--brand-on-primary)]";
  }
  if (tone === "warning") {
    return "bg-amber-100 text-amber-800 dark:bg-amber-950/90 dark:text-amber-300";
  }
  if (tone === "brand") {
    return "bg-[var(--brand-soft-bg)] text-[var(--brand-soft-text)]";
  }
  return "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";
}

export function DashboardSidebar({
  organizationId,
  organizationName,
  plan,
  userEmail,
  brandConfig,
  initialConfig,
  activeTab,
  badges,
  mobileNavOpen,
  onCloseMobileNav,
  onSelectTab,
  onFeedback,
}: DashboardSidebarProps) {
  const [config, setConfig] = useState<OrganizationSidebarConfig>(() =>
    normalizeSidebarConfig(initialConfig)
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [draftConfig, setDraftConfig] = useState<OrganizationSidebarConfig>(() =>
    normalizeSidebarConfig(initialConfig)
  );
  const [isSaving, startSaveTransition] = useTransition();
  const desktopSearchRef = useRef<HTMLInputElement | null>(null);

  const persistConfig = useCallback(
    (
      nextConfig: OrganizationSidebarConfig,
      options?: { notifySuccess?: string; revertOnError?: OrganizationSidebarConfig }
    ) => {
      const normalized = normalizeSidebarConfig(nextConfig);
      setConfig(normalized);

      startSaveTransition(async () => {
        const res = await updateSidebarConfigAction(organizationId, normalized);
        if (!res.ok) {
          if (options?.revertOnError) {
            setConfig(options.revertOnError);
          }
          onFeedback?.({
            type: "err",
            text: res.error ?? "Não foi possível salvar a preferência do menu.",
          });
        } else if (options?.notifySuccess) {
          onFeedback?.({
            type: "ok",
            text: options.notifySuccess,
          });
        }
      });
    },
    [organizationId, onFeedback]
  );

  const handleToggleCollapsed = useCallback(() => {
    const previous = config;
    const next: OrganizationSidebarConfig = {
      ...config,
      collapsed: !config.collapsed,
    };
    persistConfig(next, { revertOnError: previous });
  }, [config, persistConfig]);

  const handleToggleGroup = useCallback(
    (groupId: SidebarGroupId) => {
      const previous = config;
      const next = toggleCollapsedGroup(config, groupId);
      persistConfig(next, { revertOnError: previous });
    },
    [config, persistConfig]
  );

  // Keyboard shortcuts: Ctrl+B / Cmd+B toggles compact sidebar; Escape closes modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (customizeOpen) {
          setCustomizeOpen(false);
          return;
        }
        if (mobileNavOpen) {
          onCloseMobileNav();
        }
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        const target = e.target as HTMLElement | null;
        const tagName = target?.tagName?.toLowerCase();
        if (
          tagName === "input" ||
          tagName === "textarea" ||
          tagName === "select" ||
          target?.isContentEditable
        ) {
          return;
        }
        e.preventDefault();
        handleToggleCollapsed();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [customizeOpen, handleToggleCollapsed, mobileNavOpen, onCloseMobileNav]);

  const resolved = useMemo(
    () =>
      resolveSidebarSections({
        config,
        plan,
        searchQuery,
        badges,
      }),
    [badges, config, plan, searchQuery]
  );

  const customizationGroups = useMemo(
    () => getItemsGroupedForCustomization(draftConfig),
    [draftConfig]
  );

  const handleOpenCustomize = () => {
    setDraftConfig(normalizeSidebarConfig(config));
    setCustomizeOpen(true);
    onCloseMobileNav();
  };

  const handleSaveCustomization = () => {
    const previous = config;
    const normalized = normalizeSidebarConfig(draftConfig);
    setCustomizeOpen(false);

    if (normalized.hiddenItems.includes(activeTab)) {
      onSelectTab("appointments");
    }

    persistConfig(normalized, {
      notifySuccess: "Preferências do menu lateral salvas para sua organização.",
      revertOnError: previous,
    });
  };

  const handleResetDraft = () => {
    setDraftConfig({
      ...DEFAULT_SIDEBAR_CONFIG,
      collapsed: draftConfig.collapsed,
      collapsedGroups: [],
      hiddenItems: [],
      itemOrder: [...DEFAULT_SIDEBAR_CONFIG.itemOrder],
      pinnedItems: [],
    });
  };

  const allProItemsHidden = useMemo(
    () => PRO_TAB_IDS.every((id) => draftConfig.hiddenItems.includes(id)),
    [draftConfig.hiddenItems]
  );

  const handleToggleAllProItems = () => {
    setDraftConfig((prev) => {
      if (allProItemsHidden) {
        return normalizeSidebarConfig({
          ...prev,
          hiddenItems: prev.hiddenItems.filter(
            (id) => !PRO_TAB_IDS.includes(id)
          ),
        });
      }
      return normalizeSidebarConfig({
        ...prev,
        hiddenItems: [...prev.hiddenItems, ...PRO_TAB_IDS],
        pinnedItems: prev.pinnedItems.filter((id) => !PRO_TAB_IDS.includes(id)),
      });
    });
  };

  const handleExpandAndFocusSearch = () => {
    if (config.collapsed) {
      const previous = config;
      persistConfig({ ...config, collapsed: false }, { revertOnError: previous });
    }
    setTimeout(() => {
      desktopSearchRef.current?.focus();
    }, 120);
  };

  const renderNavButton = (item: ResolvedSidebarItem, compact: boolean) => {
    const Icon = TAB_ICONS[item.id];
    const isActive = activeTab === item.id;

    if (compact) {
      return (
        <div key={item.id} className="group relative flex justify-center">
          <button
            type="button"
            role="tab"
            aria-selected={isActive}
            aria-label={
              item.badge ? `${item.label} (${item.badge.ariaLabel})` : item.label
            }
            title={item.label}
            data-testid={`sidebar-item-${item.id}`}
            onClick={() => onSelectTab(item.id)}
            className={cn(
              "relative flex h-10 w-10 items-center justify-center rounded-lg transition-colors cursor-pointer",
              isActive
                ? "bg-[var(--brand-soft-bg)] text-[var(--brand-soft-text)] ring-1 ring-[var(--brand-border)]"
                : "text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
            {item.badge && (
              <span
                aria-hidden="true"
                className={cn(
                  "absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-bold leading-none shadow-xs",
                  getBadgeClasses(item.badge.tone, isActive)
                )}
              >
                {item.badge.count > 99 ? "99+" : item.badge.count}
              </span>
            )}
          </button>

          {/* Hover / Focus Tooltip for Compact Rail */}
          <div
            role="tooltip"
            className="pointer-events-none absolute left-full top-1/2 z-40 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
          >
            <span className="flex items-center gap-2">
              <span>{item.label}</span>
              {item.isProBadgeVisible && (
                <span className="rounded bg-[var(--brand-soft-bg)] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[var(--brand-soft-text)]">
                  Pro
                </span>
              )}
              {item.badge && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    getBadgeClasses(item.badge.tone, false)
                  )}
                >
                  {item.badge.count}
                </span>
              )}
            </span>
          </div>
        </div>
      );
    }

    return (
      <button
        key={item.id}
        type="button"
        role="tab"
        aria-selected={isActive}
        data-testid={`sidebar-item-${item.id}`}
        onClick={() => onSelectTab(item.id)}
        className={cn(
          "flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors cursor-pointer text-left",
          isActive
            ? "bg-[var(--brand-soft-bg)] text-[var(--brand-soft-text)] ring-1 ring-[var(--brand-border)]"
            : "text-[var(--text-secondary)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)]"
        )}
      >
        <Icon
          className={cn(
            "h-4 w-4 shrink-0",
            isActive ? "text-[var(--brand-primary)]" : "text-[var(--text-muted)]"
          )}
          aria-hidden="true"
        />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        {item.isProBadgeVisible && (
          <span className="shrink-0 rounded-md border border-[var(--brand-border)] bg-[var(--brand-soft-bg)] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[var(--brand-soft-text)]">
            Pro
          </span>
        )}
        {item.badge && (
          <span
            aria-label={item.badge.ariaLabel}
            className={cn(
              "shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums",
              getBadgeClasses(item.badge.tone, isActive)
            )}
          >
            {item.badge.count > 99 ? "99+" : item.badge.count}
          </span>
        )}
      </button>
    );
  };

  const renderNavigationBody = (compact: boolean, inputRef?: React.RefObject<HTMLInputElement | null>) => (
    <div
      role="tablist"
      aria-label="Seções do painel corporativo"
      className={cn(compact ? "space-y-4" : "space-y-5")}
    >
      {/* Search Bar */}
      {compact ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={handleExpandAndFocusSearch}
            aria-label="Buscar seção no menu"
            title="Buscar no menu"
            className="flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-canvas)] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-placeholder)]"
            aria-hidden="true"
          />
          <Input
            ref={inputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar no menu..."
            aria-label="Buscar seções no menu lateral"
            data-testid="sidebar-search-input"
            className="h-9 pl-8 pr-8 text-xs"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Limpar busca do menu"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>
      )}

      {/* Pinned / Favorites */}
      {resolved.pinnedItems.length > 0 && (
        <div className="space-y-1">
          {!compact ? (
            <p className="flex items-center gap-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <Pin className="h-3 w-3 text-[var(--brand-primary)]" aria-hidden="true" />
              Favoritos
            </p>
          ) : (
            <div className="mx-auto h-px w-6 bg-[var(--border-subtle)]" aria-hidden="true" />
          )}
          <div className="space-y-1">
            {resolved.pinnedItems.map((item) => renderNavButton(item, compact))}
          </div>
        </div>
      )}

      {/* Collapsible Groups */}
      {resolved.groups.map((group, groupIdx) => (
        <div key={group.id} className="space-y-1">
          {compact ? (
            groupIdx > 0 && (
              <div
                className="mx-auto my-2 h-px w-6 bg-[var(--border-subtle)]"
                aria-hidden="true"
              />
            )
          ) : (
            <button
              type="button"
              onClick={() => handleToggleGroup(group.id)}
              aria-expanded={!group.collapsed}
              aria-controls={`sidebar-group-${group.id}`}
              data-testid={`sidebar-group-toggle-${group.id}`}
              className="flex w-full items-center justify-between rounded-md px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-elevated)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span>{group.title}</span>
              <ChevronDown
                className={cn(
                  "h-3.5 w-3.5 transition-transform duration-150",
                  group.collapsed && "-rotate-90"
                )}
                aria-hidden="true"
              />
            </button>
          )}

          {(!group.collapsed || compact) && (
            <div id={`sidebar-group-${group.id}`} className="space-y-1">
              {group.items.map((item) => renderNavButton(item, compact))}
            </div>
          )}
        </div>
      ))}

      {/* Empty Search State */}
      {!compact && resolved.hasActiveSearch && resolved.visibleCount === 0 && (
        <div
          data-testid="sidebar-search-empty"
          className="rounded-xl border border-dashed border-[var(--border-strong)] p-4 text-center"
        >
          <p className="text-xs font-medium text-[var(--text-secondary)]">
            Nenhuma seção encontrada para &ldquo;{searchQuery}&rdquo;.
          </p>
          <div className="mt-2.5 flex flex-col gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setSearchQuery("")}
              className="h-7 text-xs"
            >
              Limpar busca
            </Button>
            {resolved.hiddenCount > 0 && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={handleOpenCustomize}
                className="h-7 text-xs"
              >
                Ver {resolved.hiddenCount} seção(ões) oculta(s)
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label="Menu lateral"
        data-collapsed={config.collapsed ? "true" : "false"}
        data-testid="desktop-sidebar"
        className={cn(
          "hidden shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-card)] transition-[width] duration-200 lg:flex",
          config.collapsed ? "w-[72px]" : "w-68"
        )}
      >
        {/* Brand Header + Collapse Toggle */}
        <div
          className={cn(
            "flex items-center border-b border-[var(--border-subtle)] py-4",
            config.collapsed ? "flex-col gap-2 px-2" : "justify-between gap-2 px-4"
          )}
        >
          <Link
            href="/"
            className={cn(
              "flex min-w-0 items-center gap-2.5",
              config.collapsed && "justify-center"
            )}
            title={organizationName}
          >
            {brandConfig.logoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={brandConfig.logoUrl}
                alt={organizationName}
                className="h-9 w-9 shrink-0 rounded-lg object-cover"
              />
            ) : (
              <BrandMark size="md" useBrandTokens />
            )}
            {!config.collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-[var(--text-primary)]">
                  {organizationName}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Plano {plan.toUpperCase()}
                </p>
              </div>
            )}
          </Link>

          <Button
            type="button"
            size="icon"
            variant="ghost"
            onClick={handleToggleCollapsed}
            aria-label={
              config.collapsed ? "Expandir menu lateral" : "Recolher menu lateral"
            }
            aria-expanded={!config.collapsed}
            title={
              config.collapsed
                ? "Expandir menu (Ctrl+B)"
                : "Modo compacto (Ctrl+B)"
            }
            data-testid="sidebar-collapse-toggle"
            className="h-8 w-8 shrink-0"
          >
            {config.collapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </Button>
        </div>

        {/* Navigation Items */}
        <div
          className={cn(
            "flex-1 py-4",
            config.collapsed ? "overflow-visible px-2" : "overflow-y-auto px-3"
          )}
        >
          {renderNavigationBody(config.collapsed, desktopSearchRef)}
        </div>

        {/* Footer Actions: Customize Menu + Account + Sign Out */}
        <div
          className={cn(
            "border-t border-[var(--border-subtle)] p-3",
            config.collapsed && "flex flex-col items-center gap-2 px-2"
          )}
        >
          <Button
            type="button"
            variant="outline"
            size={config.collapsed ? "icon" : "sm"}
            onClick={handleOpenCustomize}
            aria-label="Personalizar menu lateral"
            title="Personalizar menu"
            data-testid="customize-menu-button"
            className={cn(
              config.collapsed ? "h-9 w-9" : "mb-2.5 w-full justify-between text-xs"
            )}
          >
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {!config.collapsed && <span>Personalizar menu</span>}
            </span>
            {!config.collapsed && resolved.hiddenCount > 0 && (
              <span className="rounded-full bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                {resolved.hiddenCount} oculta(s)
              </span>
            )}
          </Button>

          {!config.collapsed && (
            <div className="mb-2 flex items-center justify-between gap-2 px-2">
              <p className="truncate text-xs text-[var(--text-muted)]">{userEmail}</p>
              {isSaving && (
                <Loader2
                  className="h-3 w-3 shrink-0 animate-spin text-[var(--brand-primary)]"
                  aria-label="Salvando preferências do menu"
                />
              )}
            </div>
          )}

          <form action={signOutAction} className={cn(!config.collapsed && "w-full")}>
            <Button
              type="submit"
              variant="ghost"
              size={config.collapsed ? "icon" : "sm"}
              aria-label="Sair da conta"
              title="Sair da conta"
              className={cn(
                config.collapsed ? "h-9 w-9" : "w-full justify-start"
              )}
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
              {!config.collapsed && <span>Sair da conta</span>}
            </Button>
          </form>
        </div>
      </aside>

      {/* Mobile Drawer Navigation */}
      {mobileNavOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={onCloseMobileNav}
          />
          <div className="relative z-10 flex w-76 max-w-[88vw] flex-col bg-[var(--surface-card)] shadow-xl">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3.5">
              <div className="flex min-w-0 items-center gap-2.5">
                {brandConfig.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={brandConfig.logoUrl}
                    alt={organizationName}
                    className="h-8 w-8 shrink-0 rounded-lg object-cover"
                  />
                ) : (
                  <BrandMark size="sm" useBrandTokens />
                )}
                <div className="min-w-0">
                  <span className="block truncate font-bold text-[var(--text-primary)]">
                    {organizationName}
                  </span>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    Plano {plan.toUpperCase()}
                  </span>
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Fechar menu"
                onClick={onCloseMobileNav}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </Button>
            </div>
            <div className="flex-1 overflow-y-auto p-3">
              {renderNavigationBody(false)}
            </div>
            <div className="space-y-2 border-t border-[var(--border-subtle)] p-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleOpenCustomize}
                className="w-full justify-between text-xs"
              >
                <span className="flex items-center gap-2">
                  <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                  Personalizar menu
                </span>
                {resolved.hiddenCount > 0 && (
                  <span className="rounded-full bg-[var(--surface-elevated)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
                    {resolved.hiddenCount} oculta(s)
                  </span>
                )}
              </Button>
              <p className="truncate px-2 text-xs text-[var(--text-muted)]">
                {userEmail}
              </p>
              <form action={signOutAction}>
                <Button type="submit" variant="ghost" size="sm" className="w-full justify-start">
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  Sair
                </Button>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Customize Menu Modal */}
      {customizeOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="customize-menu-title"
          data-testid="customize-menu-dialog"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setCustomizeOpen(false)}
          />
          <div className="relative z-10 flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] px-6 py-4">
              <div>
                <h2
                  id="customize-menu-title"
                  className="text-base font-bold text-[var(--text-primary)]"
                >
                  Personalizar menu lateral
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Escolha quais seções aparecem, fixe seus favoritos no topo e ajuste a
                  ordem de cada grupo. As preferências ficam salvas na sua conta.
                </p>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Fechar personalização do menu"
                onClick={() => setCustomizeOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="flex-1 space-y-5 overflow-y-auto px-6 py-4">
              {/* Plan-aware quick action */}
              {plan === "free" && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--brand-border)] bg-[var(--brand-soft-bg)] px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs text-[var(--brand-soft-text)]">
                    <Sparkles className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      Você está no <strong>Plano FREE</strong>. Pode ocultar as seções
                      marcadas como <strong>PRO</strong> para deixar o menu mais limpo.
                    </span>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={handleToggleAllProItems}
                    data-testid="toggle-pro-items-button"
                    className="h-7 shrink-0 text-xs"
                  >
                    {allProItemsHidden ? "Mostrar itens Pro" : "Ocultar itens Pro"}
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                <span>
                  Favoritos fixados:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {draftConfig.pinnedItems.length}/{MAX_PINNED_ITEMS}
                  </strong>
                </span>
                <span>
                  Seções ocultas:{" "}
                  <strong className="text-[var(--text-primary)]">
                    {draftConfig.hiddenItems.length}
                  </strong>
                </span>
              </div>

              {customizationGroups.map(({ group, items }) => (
                <div key={group.id} className="space-y-2">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.title}
                  </h3>
                  <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
                    {items.map((item, idx) => {
                      const Icon = TAB_ICONS[item.id];
                      const isHidden = draftConfig.hiddenItems.includes(item.id);
                      const isPinned = draftConfig.pinnedItems.includes(item.id);
                      const canPinMore =
                        isPinned || draftConfig.pinnedItems.length < MAX_PINNED_ITEMS;

                      return (
                        <div
                          key={item.id}
                          className={cn(
                            "flex items-center justify-between gap-3 px-3.5 py-2.5 transition-opacity",
                            isHidden && "opacity-60"
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-card)] text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)]">
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                                  {item.label}
                                </span>
                                {item.required && (
                                  <Badge variant="secondary" className="text-[10px]">
                                    Obrigatório
                                  </Badge>
                                )}
                                {item.minPlan === "pro" && (
                                  <Badge
                                    variant={plan === "pro" ? "success" : "secondary"}
                                    className="text-[10px]"
                                  >
                                    PRO
                                  </Badge>
                                )}
                              </div>
                              <p className="truncate text-xs text-[var(--text-muted)]">
                                {item.description}
                              </p>
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-1">
                            {/* Reorder Up/Down */}
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={idx === 0}
                              aria-label={`Mover ${item.label} para cima`}
                              onClick={() =>
                                setDraftConfig((prev) => ({
                                  ...prev,
                                  itemOrder: moveSidebarItemWithinGroup(
                                    prev.itemOrder,
                                    item.id,
                                    "up"
                                  ),
                                }))
                              }
                              className="h-7 w-7"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={idx === items.length - 1}
                              aria-label={`Mover ${item.label} para baixo`}
                              onClick={() =>
                                setDraftConfig((prev) => ({
                                  ...prev,
                                  itemOrder: moveSidebarItemWithinGroup(
                                    prev.itemOrder,
                                    item.id,
                                    "down"
                                  ),
                                }))
                              }
                              className="h-7 w-7"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </Button>

                            {/* Pin Favorite */}
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={isHidden || !canPinMore}
                              aria-label={
                                isPinned
                                  ? `Remover ${item.label} dos favoritos`
                                  : `Fixar ${item.label} nos favoritos`
                              }
                              title={
                                isPinned
                                  ? "Remover dos favoritos"
                                  : canPinMore
                                    ? "Fixar nos favoritos"
                                    : `Limite de ${MAX_PINNED_ITEMS} favoritos atingido`
                              }
                              data-testid={`pin-item-${item.id}`}
                              onClick={() =>
                                setDraftConfig((prev) => togglePinnedItem(prev, item.id))
                              }
                              className={cn(
                                "h-7 w-7",
                                isPinned && "text-[var(--brand-primary)]"
                              )}
                            >
                              {isPinned ? (
                                <PinOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Pin className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </Button>

                            {/* Show / Hide */}
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              disabled={item.required}
                              aria-label={
                                isHidden
                                  ? `Mostrar ${item.label} no menu`
                                  : `Ocultar ${item.label} do menu`
                              }
                              title={
                                item.required
                                  ? "Seção essencial não pode ser ocultada"
                                  : isHidden
                                    ? "Mostrar no menu"
                                    : "Ocultar do menu"
                              }
                              data-testid={`toggle-visibility-${item.id}`}
                              onClick={() =>
                                setDraftConfig((prev) => toggleHiddenItem(prev, item.id))
                              }
                              className="h-7 w-7"
                            >
                              {isHidden ? (
                                <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--surface-canvas)] px-6 py-3.5">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleResetDraft}
                data-testid="reset-sidebar-config-button"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Restaurar padrão
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setCustomizeOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={isSaving}
                  onClick={handleSaveCustomization}
                  data-testid="save-sidebar-config-button"
                >
                  {isSaving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  )}
                  Salvar menu
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
