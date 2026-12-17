import type {
  Appointment,
  AvailabilityOverride,
  DashboardTabId,
  OrganizationSidebarConfig,
  OrganizationWebhook,
  PlanType,
  Service,
  SidebarGroupId,
  StaffMember,
  WaitlistEntry,
} from "@/types/database";

export const DASHBOARD_TAB_IDS = [
  "appointments",
  "waitlist",
  "staff",
  "services",
  "availability",
  "overrides",
  "branding",
  "webhooks",
  "history",
  "share",
  "lgpd",
  "settings",
] as const satisfies readonly DashboardTabId[];

export const SIDEBAR_GROUP_IDS = [
  "operation",
  "catalog",
  "customization",
] as const satisfies readonly SidebarGroupId[];

export const MAX_PINNED_ITEMS = 5;

export interface SidebarGroupDefinition {
  id: SidebarGroupId;
  title: string;
}

export interface SidebarItemDefinition {
  id: DashboardTabId;
  groupId: SidebarGroupId;
  label: string;
  description: string;
  required: boolean;
  minPlan: PlanType;
  keywords: readonly string[];
}

export type SidebarBadgeTone = "brand" | "warning" | "neutral";

export interface SidebarBadge {
  count: number;
  tone: SidebarBadgeTone;
  ariaLabel: string;
}

export interface ResolvedSidebarItem extends SidebarItemDefinition {
  badge: SidebarBadge | null;
  isProBadgeVisible: boolean;
  isPinned: boolean;
}

export interface ResolvedSidebarGroup {
  id: SidebarGroupId;
  title: string;
  collapsed: boolean;
  items: ResolvedSidebarItem[];
}

export const SIDEBAR_GROUPS: readonly SidebarGroupDefinition[] = [
  { id: "operation", title: "Operação" },
  { id: "catalog", title: "Catálogo & Horários" },
  { id: "customization", title: "Personalização & Segurança" },
] as const;

export const SIDEBAR_ITEMS: readonly SidebarItemDefinition[] = [
  {
    id: "appointments",
    groupId: "operation",
    label: "Agenda",
    description: "Calendário semanal, lista de clientes e status dos horários",
    required: true,
    minPlan: "free",
    keywords: ["calendario", "horarios", "reservas", "clientes", "agendamentos"],
  },
  {
    id: "waitlist",
    groupId: "operation",
    label: "Lista de Espera",
    description: "Clientes aguardando abertura de horários",
    required: false,
    minPlan: "free",
    keywords: ["fila", "espera", "vagas", "encaminhar"],
  },
  {
    id: "staff",
    groupId: "operation",
    label: "Equipe",
    description: "Profissionais e distribuição automática de atendimentos",
    required: false,
    minPlan: "pro",
    keywords: ["profissionais", "colaboradores", "membros", "time", "round-robin"],
  },
  {
    id: "services",
    groupId: "catalog",
    label: "Serviços",
    description: "Catálogo de atendimentos, durações, preços e sinais",
    required: false,
    minPlan: "free",
    keywords: ["catalogo", "precos", "valor", "sinal", "duracao", "atendimentos"],
  },
  {
    id: "availability",
    groupId: "catalog",
    label: "Disponibilidade",
    description: "Dias da semana, expediente e pausas de almoço",
    required: false,
    minPlan: "free",
    keywords: ["horarios", "expediente", "pausas", "almoco", "intervalos", "semana"],
  },
  {
    id: "overrides",
    groupId: "catalog",
    label: "Bloqueios / Feriados",
    description: "Datas bloqueadas, folgas e horários especiais",
    required: false,
    minPlan: "free",
    keywords: ["feriados", "folgas", "excecoes", "bloqueios", "recesso"],
  },
  {
    id: "branding",
    groupId: "customization",
    label: "Aparência & Marca",
    description: "Logo, cores, tipografia e identidade visual da página",
    required: false,
    minPlan: "pro",
    keywords: ["marca", "logo", "cores", "tema", "fonte", "visual", "white-label"],
  },
  {
    id: "webhooks",
    groupId: "customization",
    label: "Integrações",
    description: "Notificações automáticas para sistemas externos",
    required: false,
    minPlan: "pro",
    keywords: ["webhooks", "integracoes", "api", "automacao", "eventos"],
  },
  {
    id: "history",
    groupId: "customization",
    label: "Histórico",
    description: "Linha do tempo de criações, remarcações e cancelamentos",
    required: false,
    minPlan: "free",
    keywords: ["historico", "eventos", "auditoria", "registros", "atividades"],
  },
  {
    id: "share",
    groupId: "customization",
    label: "QR Code & Site",
    description: "Link público, QR Code para impressão e código para site",
    required: false,
    minPlan: "free",
    keywords: ["qr", "compartilhar", "embed", "incorporar", "link", "site"],
  },
  {
    id: "lgpd",
    groupId: "customization",
    label: "Privacidade & LGPD",
    description: "Exportação de dados, consentimentos e registros de segurança",
    required: false,
    minPlan: "free",
    keywords: ["privacidade", "lgpd", "dados", "seguranca", "exportar"],
  },
  {
    id: "settings",
    groupId: "customization",
    label: "Configurações & Plano",
    description: "Dados da empresa, fuso horário, lembretes e assinatura",
    required: true,
    minPlan: "free",
    keywords: ["configuracoes", "plano", "conta", "lembretes", "fuso", "slug", "excluir"],
  },
] as const;

const ITEM_BY_ID: Record<DashboardTabId, SidebarItemDefinition> = SIDEBAR_ITEMS.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<DashboardTabId, SidebarItemDefinition>
);

const VALID_TAB_SET = new Set<string>(DASHBOARD_TAB_IDS);
const VALID_GROUP_SET = new Set<string>(SIDEBAR_GROUP_IDS);

export const REQUIRED_TAB_IDS: readonly DashboardTabId[] = SIDEBAR_ITEMS.filter(
  (item) => item.required
).map((item) => item.id);

export const PRO_TAB_IDS: readonly DashboardTabId[] = SIDEBAR_ITEMS.filter(
  (item) => item.minPlan === "pro"
).map((item) => item.id);

export const DEFAULT_SIDEBAR_CONFIG: OrganizationSidebarConfig = {
  collapsed: false,
  collapsedGroups: [],
  hiddenItems: [],
  itemOrder: [...DASHBOARD_TAB_IDS],
  pinnedItems: [],
};

export function isValidDashboardTab(value: unknown): value is DashboardTabId {
  return typeof value === "string" && VALID_TAB_SET.has(value);
}

export function isValidSidebarGroup(value: unknown): value is SidebarGroupId {
  return typeof value === "string" && VALID_GROUP_SET.has(value);
}

export function getSidebarItemDefinition(id: DashboardTabId): SidebarItemDefinition {
  return ITEM_BY_ID[id];
}

function dedupe<T>(values: readonly T[]): T[] {
  return Array.from(new Set(values));
}

export function normalizeSidebarConfig(
  raw?: Partial<OrganizationSidebarConfig> | null
): OrganizationSidebarConfig {
  const collapsed = Boolean(raw?.collapsed);

  const collapsedGroups = dedupe(
    Array.isArray(raw?.collapsedGroups)
      ? raw.collapsedGroups.filter(isValidSidebarGroup)
      : []
  );

  const requiredSet = new Set<DashboardTabId>(REQUIRED_TAB_IDS);
  const hiddenItems = dedupe(
    Array.isArray(raw?.hiddenItems)
      ? raw.hiddenItems.filter(
          (id): id is DashboardTabId =>
            isValidDashboardTab(id) && !requiredSet.has(id)
        )
      : []
  );
  const hiddenSet = new Set<DashboardTabId>(hiddenItems);

  const customOrder = dedupe(
    Array.isArray(raw?.itemOrder)
      ? raw.itemOrder.filter(isValidDashboardTab)
      : []
  );
  const customOrderSet = new Set<DashboardTabId>(customOrder);
  const itemOrder: DashboardTabId[] = [
    ...customOrder,
    ...DASHBOARD_TAB_IDS.filter((id) => !customOrderSet.has(id)),
  ];

  const pinnedItems = dedupe(
    Array.isArray(raw?.pinnedItems)
      ? raw.pinnedItems.filter(
          (id): id is DashboardTabId =>
            isValidDashboardTab(id) && !hiddenSet.has(id)
        )
      : []
  ).slice(0, MAX_PINNED_ITEMS);

  return {
    collapsed,
    collapsedGroups,
    hiddenItems,
    itemOrder,
    pinnedItems,
  };
}

export function resolveActiveTab(
  requestedTab: string | string[] | null | undefined,
  config?: Partial<OrganizationSidebarConfig> | null
): DashboardTabId {
  const candidate = Array.isArray(requestedTab) ? requestedTab[0] : requestedTab;
  if (!isValidDashboardTab(candidate)) {
    return "appointments";
  }
  const normalized = normalizeSidebarConfig(config);
  if (normalized.hiddenItems.includes(candidate)) {
    return "appointments";
  }
  return candidate;
}

export interface SidebarBadgeSource {
  appointments: Pick<Appointment, "status">[];
  waitlistEntries: Pick<WaitlistEntry, "status">[];
  staffMembers: Pick<StaffMember, "active">[];
  services: Pick<Service, "active">[];
  availabilityOverrides: Pick<AvailabilityOverride, "override_date">[];
  webhooks: Pick<OrganizationWebhook, "active">[];
}

export function computeSidebarBadges(
  source: SidebarBadgeSource,
  referenceDateIso?: string
): Partial<Record<DashboardTabId, SidebarBadge>> {
  const badges: Partial<Record<DashboardTabId, SidebarBadge>> = {};

  const confirmedAppointments = source.appointments.filter(
    (a) => a.status === "confirmed"
  ).length;
  if (confirmedAppointments > 0) {
    badges.appointments = {
      count: confirmedAppointments,
      tone: "brand",
      ariaLabel: `${confirmedAppointments} agendamento(s) confirmado(s)`,
    };
  }

  const waitingCount = source.waitlistEntries.filter(
    (w) => w.status === "waiting"
  ).length;
  if (waitingCount > 0) {
    badges.waitlist = {
      count: waitingCount,
      tone: "warning",
      ariaLabel: `${waitingCount} cliente(s) na lista de espera`,
    };
  }

  const activeStaffCount = source.staffMembers.filter((s) => s.active).length;
  if (activeStaffCount > 0) {
    badges.staff = {
      count: activeStaffCount,
      tone: "neutral",
      ariaLabel: `${activeStaffCount} profissional(is) ativo(s)`,
    };
  }

  const activeServicesCount = source.services.filter((s) => s.active).length;
  if (activeServicesCount > 0) {
    badges.services = {
      count: activeServicesCount,
      tone: "neutral",
      ariaLabel: `${activeServicesCount} serviço(s) ativo(s)`,
    };
  }

  const todayYmd = (referenceDateIso ?? new Date().toISOString()).slice(0, 10);
  const upcomingOverridesCount = source.availabilityOverrides.filter(
    (ov) => ov.override_date >= todayYmd
  ).length;
  if (upcomingOverridesCount > 0) {
    badges.overrides = {
      count: upcomingOverridesCount,
      tone: "neutral",
      ariaLabel: `${upcomingOverridesCount} bloqueio(s) ou feriado(s) futuro(s)`,
    };
  }

  const activeWebhooksCount = source.webhooks.filter((w) => w.active).length;
  if (activeWebhooksCount > 0) {
    badges.webhooks = {
      count: activeWebhooksCount,
      tone: "neutral",
      ariaLabel: `${activeWebhooksCount} integração(ões) ativa(s)`,
    };
  }

  return badges;
}

function normalizeForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function matchesSearch(item: SidebarItemDefinition, normalizedQuery: string): boolean {
  if (!normalizedQuery) return true;
  if (normalizeForSearch(item.label).includes(normalizedQuery)) return true;
  if (normalizeForSearch(item.description).includes(normalizedQuery)) return true;
  return item.keywords.some((kw) => normalizeForSearch(kw).includes(normalizedQuery));
}

export interface ResolveSidebarSectionsParams {
  config: OrganizationSidebarConfig;
  plan: PlanType;
  searchQuery?: string;
  badges?: Partial<Record<DashboardTabId, SidebarBadge>>;
}

export interface ResolvedSidebarState {
  pinnedItems: ResolvedSidebarItem[];
  groups: ResolvedSidebarGroup[];
  hiddenCount: number;
  visibleCount: number;
  hasActiveSearch: boolean;
}

export function resolveSidebarSections({
  config,
  plan,
  searchQuery = "",
  badges = {},
}: ResolveSidebarSectionsParams): ResolvedSidebarState {
  const normalized = normalizeSidebarConfig(config);
  const normalizedQuery = normalizeForSearch(searchQuery);
  const hasActiveSearch = normalizedQuery.length > 0;
  const hiddenSet = new Set<DashboardTabId>(normalized.hiddenItems);
  const pinnedSet = new Set<DashboardTabId>(normalized.pinnedItems);
  const collapsedGroupSet = new Set<SidebarGroupId>(normalized.collapsedGroups);

  const toResolvedItem = (id: DashboardTabId): ResolvedSidebarItem => {
    const def = ITEM_BY_ID[id];
    return {
      ...def,
      badge: badges[id] ?? null,
      isProBadgeVisible: plan === "free" && def.minPlan === "pro",
      isPinned: pinnedSet.has(id),
    };
  };

  const pinnedItems = normalized.pinnedItems
    .filter((id) => !hiddenSet.has(id))
    .map(toResolvedItem)
    .filter((item) => matchesSearch(item, normalizedQuery));

  let visibleCount = 0;
  const groups: ResolvedSidebarGroup[] = SIDEBAR_GROUPS.map((group) => {
    const orderedGroupIds = normalized.itemOrder.filter(
      (id) => ITEM_BY_ID[id].groupId === group.id && !hiddenSet.has(id)
    );
    const items = orderedGroupIds
      .map(toResolvedItem)
      .filter((item) => matchesSearch(item, normalizedQuery));
    visibleCount += items.length;

    return {
      id: group.id,
      title: group.title,
      // Auto-expand groups with matches during active search
      collapsed: hasActiveSearch ? false : collapsedGroupSet.has(group.id),
      items,
    };
  }).filter((group) => group.items.length > 0);

  return {
    pinnedItems,
    groups,
    hiddenCount: normalized.hiddenItems.length,
    visibleCount,
    hasActiveSearch,
  };
}

export function toggleCollapsedGroup(
  config: OrganizationSidebarConfig,
  groupId: SidebarGroupId
): OrganizationSidebarConfig {
  const normalized = normalizeSidebarConfig(config);
  const exists = normalized.collapsedGroups.includes(groupId);
  return {
    ...normalized,
    collapsedGroups: exists
      ? normalized.collapsedGroups.filter((id) => id !== groupId)
      : [...normalized.collapsedGroups, groupId],
  };
}

export function toggleHiddenItem(
  config: OrganizationSidebarConfig,
  itemId: DashboardTabId
): OrganizationSidebarConfig {
  const normalized = normalizeSidebarConfig(config);
  if (ITEM_BY_ID[itemId].required) {
    return normalized;
  }
  const isHidden = normalized.hiddenItems.includes(itemId);
  const nextHidden = isHidden
    ? normalized.hiddenItems.filter((id) => id !== itemId)
    : [...normalized.hiddenItems, itemId];
  const nextPinned = isHidden
    ? normalized.pinnedItems
    : normalized.pinnedItems.filter((id) => id !== itemId);

  return normalizeSidebarConfig({
    ...normalized,
    hiddenItems: nextHidden,
    pinnedItems: nextPinned,
  });
}

export function togglePinnedItem(
  config: OrganizationSidebarConfig,
  itemId: DashboardTabId
): OrganizationSidebarConfig {
  const normalized = normalizeSidebarConfig(config);
  if (normalized.hiddenItems.includes(itemId)) {
    return normalized;
  }
  const isPinned = normalized.pinnedItems.includes(itemId);
  if (isPinned) {
    return {
      ...normalized,
      pinnedItems: normalized.pinnedItems.filter((id) => id !== itemId),
    };
  }
  if (normalized.pinnedItems.length >= MAX_PINNED_ITEMS) {
    return normalized;
  }
  return {
    ...normalized,
    pinnedItems: [...normalized.pinnedItems, itemId],
  };
}

export function moveSidebarItemWithinGroup(
  itemOrder: readonly DashboardTabId[],
  itemId: DashboardTabId,
  direction: "up" | "down"
): DashboardTabId[] {
  const normalizedOrder = normalizeSidebarConfig({ itemOrder: [...itemOrder] }).itemOrder;
  const targetGroup = ITEM_BY_ID[itemId].groupId;

  const groupPositions: number[] = [];
  normalizedOrder.forEach((id, idx) => {
    if (ITEM_BY_ID[id].groupId === targetGroup) {
      groupPositions.push(idx);
    }
  });

  const posInGroup = groupPositions.findIndex(
    (orderIdx) => normalizedOrder[orderIdx] === itemId
  );
  if (posInGroup < 0) return normalizedOrder;

  const swapWithInGroup = direction === "up" ? posInGroup - 1 : posInGroup + 1;
  if (swapWithInGroup < 0 || swapWithInGroup >= groupPositions.length) {
    return normalizedOrder;
  }

  const next = [...normalizedOrder];
  const idxA = groupPositions[posInGroup];
  const idxB = groupPositions[swapWithInGroup];
  [next[idxA], next[idxB]] = [next[idxB], next[idxA]];
  return next;
}

export function getItemsGroupedForCustomization(
  config: OrganizationSidebarConfig
): Array<{
  group: SidebarGroupDefinition;
  items: SidebarItemDefinition[];
}> {
  const normalized = normalizeSidebarConfig(config);
  return SIDEBAR_GROUPS.map((group) => ({
    group,
    items: normalized.itemOrder
      .filter((id) => ITEM_BY_ID[id].groupId === group.id)
      .map((id) => ITEM_BY_ID[id]),
  }));
}
