"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Trash2, UserCheck } from "lucide-react";
import type { StaffMember } from "@/types/database";
import {
  createStaffAction,
  deleteStaffAction,
  toggleStaffAction,
} from "@/app/actions/dashboard";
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

export function StaffPanel({
  organizationId,
  staffMembers,
  onFeedback,
}: {
  organizationId: string;
  staffMembers: StaffMember[];
  onFeedback: (fb: { type: "ok" | "err"; text: string }) => void;
}) {
  const [name, setName] = useState("");
  const [roleTitle, setRoleTitle] = useState("");
  const [email, setEmail] = useState("");
  const [isPending, startTransition] = useTransition();

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    startTransition(async () => {
      const res = await createStaffAction(organizationId, {
        name,
        roleTitle,
        email,
      });
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao adicionar profissional." });
        return;
      }
      setName("");
      setRoleTitle("");
      setEmail("");
      onFeedback({
        type: "ok",
        text: "Profissional adicionado à equipe (Round-Robin atualizado).",
      });
    });
  };

  const handleToggle = (id: string, active: boolean) => {
    startTransition(async () => {
      const res = await toggleStaffAction(id, active);
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao atualizar status." });
      }
    });
  };

  const handleDelete = (id: string) => {
    startTransition(async () => {
      const res = await deleteStaffAction(id);
      if (!res.ok) {
        onFeedback({ type: "err", text: res.error ?? "Erro ao remover profissional." });
      } else {
        onFeedback({ type: "ok", text: "Profissional removido da equipe." });
      }
    });
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-emerald-600" />
            Equipe de Profissionais
          </CardTitle>
          <CardDescription>
            A constraint GiST permite agendamentos paralelos para profissionais diferentes
            e distribui reservas automaticamente via Round-Robin.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {staffMembers.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">
              Nenhum profissional cadastrado. Sem equipe, a organização opera como agenda única.
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {staffMembers.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{st.name}</p>
                      <Badge variant={st.active ? "success" : "secondary"}>
                        {st.active ? "Ativo" : "Inativo"}
                      </Badge>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {st.role_title || "Profissional"}
                      {st.email ? ` · ${st.email}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={isPending}
                      onClick={() => handleToggle(st.id, !st.active)}
                    >
                      {st.active ? "Desativar" : "Ativar"}
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      disabled={isPending}
                      onClick={() => handleDelete(st.id)}
                    >
                      <Trash2 className="h-4 w-4 text-slate-400 hover:text-red-600" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Adicionar profissional</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="st-name">Nome *</Label>
              <Input
                id="st-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: Dra. Beatriz Lima"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-role">Especialidade / Cargo</Label>
              <Input
                id="st-role"
                value={roleTitle}
                onChange={(e) => setRoleTitle(e.target.value)}
                placeholder="Ex.: Nutricionista Esportiva"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="st-email">E-mail (opcional)</Label>
              <Input
                id="st-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="beatriz@clinica.com"
              />
            </div>
            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={isPending}
            >
              {isPending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Plus className="h-4 w-4" />
              )}
              Adicionar à equipe
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
