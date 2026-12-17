"use client";

import { useEffect, useState, useTransition } from "react";
import { AlertTriangle, Loader2, Trash2, X } from "lucide-react";
import { deleteAccountAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface DeleteAccountSectionProps {
  organizationName: string;
  userEmail: string;
}

export function DeleteAccountSection({
  organizationName,
  userEmail,
}: DeleteAccountSectionProps) {
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmationText, setConfirmationText] = useState("");
  const [acknowledgePermanent, setAcknowledgePermanent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isPending) {
        setModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [modalOpen, isPending]);

  const canConfirm =
    confirmationText.trim().toUpperCase() === "EXCLUIR" &&
    acknowledgePermanent &&
    !isPending;

  const handleOpen = () => {
    setConfirmationText("");
    setAcknowledgePermanent(false);
    setError(null);
    setModalOpen(true);
  };

  const handleConfirmDelete = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canConfirm) return;
    setError(null);

    startTransition(async () => {
      const res = await deleteAccountAction({
        confirmationText,
        acknowledgePermanent: true,
      });
      if (res?.error) {
        setError(res.error);
      }
    });
  };

  return (
    <>
      <Card className="border-red-300/80 dark:border-red-900/80">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base text-red-700 dark:text-red-400">
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            Excluir conta permanentemente
          </CardTitle>
          <CardDescription>
            Remove sua conta (<strong>{userEmail}</strong>), a página de agendamento
            de <strong>{organizationName}</strong>, serviços, equipe e todo o
            histórico de horários. Esta ação não pode ser desfeita.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Button
            type="button"
            variant="destructive"
            onClick={handleOpen}
            data-testid="open-delete-account-button"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            Excluir minha conta
          </Button>
        </CardContent>
      </Card>

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-dialog-title"
          data-testid="delete-account-dialog"
        >
          <div className="w-full max-w-md rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-card)] p-6 text-[var(--text-primary)] shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-300">
                  <AlertTriangle className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2
                    id="delete-account-dialog-title"
                    className="text-base font-bold text-[var(--text-primary)]"
                  >
                    Confirmar exclusão da conta
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Ação permanente e irreversível
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                aria-label="Fechar janela de confirmação"
                disabled={isPending}
                onClick={() => setModalOpen(false)}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>

            <div className="mt-4 rounded-xl border border-red-200 bg-red-50/80 p-3.5 text-xs leading-relaxed text-red-900 dark:border-red-900/70 dark:bg-red-950/50 dark:text-red-200">
              Ao confirmar, serão excluídos de forma definitiva:
              <ul className="mt-1.5 list-disc space-y-1 pl-4">
                <li>Seu acesso de login ({userEmail})</li>
                <li>A página pública de agendamento de {organizationName}</li>
                <li>Todos os serviços, horários, equipe e agendamentos</li>
              </ul>
            </div>

            <form onSubmit={handleConfirmDelete} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="delete-confirm-input">
                  Digite <strong>EXCLUIR</strong> para confirmar:
                </Label>
                <Input
                  id="delete-confirm-input"
                  autoComplete="off"
                  placeholder="EXCLUIR"
                  value={confirmationText}
                  onChange={(e) => setConfirmationText(e.target.value)}
                  data-testid="delete-account-confirm-input"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-secondary)]">
                <input
                  type="checkbox"
                  checked={acknowledgePermanent}
                  onChange={(e) => setAcknowledgePermanent(e.target.checked)}
                  data-testid="delete-account-checkbox"
                  className="mt-0.5 h-4 w-4 rounded border-[var(--border-strong)] accent-red-600"
                />
                <span>
                  Entendo que esta exclusão é definitiva e que meus dados não
                  poderão ser recuperados depois.
                </span>
              </label>

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/80 dark:text-red-200"
                  data-testid="delete-account-error"
                >
                  {error}
                </div>
              )}

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  disabled={isPending}
                  onClick={() => setModalOpen(false)}
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  variant="destructive"
                  disabled={!canConfirm}
                  data-testid="confirm-delete-account-button"
                >
                  {isPending ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  {isPending ? "Excluindo..." : "Confirmar exclusão definitiva"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
