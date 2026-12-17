"use client";

import { useState, useTransition } from "react";
import {
  Check,
  Copy,
  Loader2,
  Plus,
  Send,
  Trash2,
  Webhook,
} from "lucide-react";
import type { OrganizationWebhook, WebhookDelivery } from "@/types/database";
import {
  createWebhookAction,
  deleteWebhookAction,
  testWebhookAction,
  toggleWebhookAction,
} from "@/app/actions/dashboard";
import { formatInTimezone } from "@/lib/slots";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const ALL_EVENTS = [
  { id: "appointment.created" as const, label: "Agendamento criado" },
  { id: "appointment.confirmed" as const, label: "Presença confirmada" },
  { id: "appointment.rescheduled" as const, label: "Horário reagendado" },
  { id: "appointment.cancelled" as const, label: "Reserva cancelada" },
];

type WebhookEventSelection = (typeof ALL_EVENTS)[number]["id"];

export function WebhooksPanel({
  organizationId,
  timezone,
  webhooks,
  deliveries,
  onFeedback,
}: {
  organizationId: string;
  timezone: string;
  webhooks: OrganizationWebhook[];
  deliveries: WebhookDelivery[];
  onFeedback: (fb: { type: "ok" | "err"; text: string }) => void;
}) {
  const [url, setUrl] = useState("");
  const [selectedEvents, setSelectedEvents] = useState<WebhookEventSelection[]>([
    "appointment.created",
    "appointment.confirmed",
    "appointment.rescheduled",
    "appointment.cancelled",
  ]);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const toggleEvent = (eventId: WebhookEventSelection) => {
    setSelectedEvents((prev) =>
      prev.includes(eventId)
        ? prev.filter((e) => e !== eventId)
        : [...prev, eventId]
    );
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createWebhookAction(organizationId, {
        url,
        events: selectedEvents,
      });
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao criar webhook." });
        return;
      }
      setUrl("");
      onFeedback({
        type: "ok",
        text: "Integração criada com sucesso.",
      });
    });
  };

  const handleCopySecret = async (id: string, secret: string) => {
    await navigator.clipboard.writeText(secret);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const handleTest = (id: string) => {
    startTransition(async () => {
      const res = await testWebhookAction(id);
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Falha no teste." });
      } else {
        onFeedback({
          type: "ok",
          text: `Evento de teste entregue com sucesso (HTTP ${res.status ?? 200}).`,
        });
      }
    });
  };

  const handleToggle = (id: string, active: boolean) => {
    startTransition(async () => {
      const res = await toggleWebhookAction(id, active);
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao atualizar." });
      }
    });
  };

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const res = await deleteWebhookAction(id);
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao excluir." });
      } else {
        onFeedback({ type: "ok", text: "Webhook removido." });
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Webhook className="h-5 w-5 text-[var(--brand-primary)]" />
              Integrações automáticas (Webhooks)
            </CardTitle>
            <CardDescription>
              Avise outros sistemas automaticamente (WhatsApp, planilhas, CRM ou
              ferramentas de automação) sempre que houver um novo agendamento,
              confirmação de presença ou cancelamento.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {webhooks.length === 0 ? (
              <p className="py-8 text-center text-sm text-[var(--text-muted)]">
                Nenhuma integração conectada ainda. Se quiser conectar a agenda com
                outra ferramenta, informe o endereço ao lado.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {webhooks.map((wh) => (
                  <div key={wh.id} className="space-y-2 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <Badge variant={wh.active ? "success" : "secondary"}>
                          {wh.active ? "Ativo" : "Pausado"}
                        </Badge>
                        <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {wh.url}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleTest(wh.id)}
                        >
                          <Send className="h-3.5 w-3.5" />
                          Testar
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleToggle(wh.id, !wh.active)}
                        >
                          {wh.active ? "Pausar" : "Ativar"}
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          disabled={isPending}
                          onClick={() => handleDelete(wh.id)}
                        >
                          <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                        </Button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span>Eventos: {wh.events.join(", ")}</span>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => handleCopySecret(wh.id, wh.secret)}
                        className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline cursor-pointer"
                      >
                        {copiedId === wh.id ? (
                          <Check className="h-3 w-3" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                        {copiedId === wh.id
                          ? "Secret copiado!"
                          : `${wh.secret.slice(0, 12)}••• (copiar secret)`}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle>Nova integração</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="wh-url">Endereço de destino (URL) *</Label>
                <Input
                  id="wh-url"
                  type="url"
                  required
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  placeholder="https://seusistema.com.br/avisos"
                />
              </div>

              <div className="space-y-2">
                <Label>Quando avisar o outro sistema</Label>
                <div className="space-y-2">
                  {ALL_EVENTS.map((ev) => (
                    <label
                      key={ev.id}
                      className="flex items-center gap-2.5 text-sm text-[var(--text-secondary)] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedEvents.includes(ev.id)}
                        onChange={() => toggleEvent(ev.id)}
                        className="h-4 w-4 rounded border-[var(--border-strong)] accent-[var(--brand-primary)]"
                      />
                      <span>{ev.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={isPending || selectedEvents.length === 0}
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Salvar integração
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Delivery Logs */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Histórico de envios</CardTitle>
          <CardDescription>
            Acompanhe os avisos enviados recentemente para seus outros sistemas.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {deliveries.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Nenhuma entrega registrada ainda.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {deliveries.map((d) => (
                <div
                  key={d.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <Badge variant={d.success ? "success" : "destructive"}>
                      {d.response_status ?? "ERR"}
                    </Badge>
                    <code className="text-xs font-medium text-slate-800 dark:text-slate-200">
                      {d.event_type}
                    </code>
                  </div>
                  <span className="text-xs text-slate-400">
                    {formatInTimezone(d.delivered_at, timezone)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
