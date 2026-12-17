"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, Sparkles, LogIn } from "lucide-react";
import { loginSchema, type LoginInput } from "@/lib/validations";
import { signInAction, signInDemoAction } from "@/app/actions/auth";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function LoginForm({ demoMode }: { demoMode: boolean }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [isDemoPending, startDemoTransition] = useTransition();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const onSubmit = (data: LoginInput) => {
    setServerError(null);
    startTransition(async () => {
      const res = await signInAction(data);
      if (res?.error) {
        setServerError(res.error);
      }
    });
  };

  const handleDemoLogin = () => {
    setServerError(null);
    startDemoTransition(async () => {
      const res = await signInDemoAction();
      if (res?.error) {
        setServerError(res.error);
      }
    });
  };

  return (
    <div className="space-y-5">
      <Button
        type="button"
        variant="primary"
        size="lg"
        className="w-full"
        onClick={handleDemoLogin}
        disabled={isDemoPending || isPending}
        data-testid="demo-login-button"
      >
        {isDemoPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
        Entrar como Demo (1 clique)
      </Button>

      <GoogleAuthButton label="Continuar com Google (SSO / OAuth 2.0)" />

      {demoMode && (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
          Modo Demo local ativo (sem variáveis do Supabase). Você pode testar o painel
          completo imediatamente.
        </p>
      )}

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-slate-200 dark:border-slate-800" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-slate-400 dark:bg-slate-900 dark:text-slate-500">
            ou use sua conta
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">E-mail</Label>
          <Input
            id="email"
            type="email"
            placeholder="voce@empresa.com"
            autoComplete="email"
            {...register("email")}
          />
          {errors.email && (
            <p className="text-xs text-red-600">{errors.email.message}</p>
          )}
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Senha</Label>
          <Input
            id="password"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            {...register("password")}
          />
          {errors.password && (
            <p className="text-xs text-red-600">{errors.password.message}</p>
          )}
        </div>

        {serverError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {serverError}
          </div>
        )}

        <Button
          type="submit"
          variant="default"
          className="w-full"
          disabled={isPending || isDemoPending}
        >
          {isPending ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <LogIn className="h-4 w-4" />
          )}
          Entrar
        </Button>

        <p className="pt-1 text-center text-xs text-slate-500">
          Ainda não tem conta?{" "}
          <Link href="/signup" className="font-medium text-emerald-700 hover:underline">
            Criar agenda grátis
          </Link>
        </p>
      </form>
    </div>
  );
}
