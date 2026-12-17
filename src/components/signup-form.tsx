"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2, UserPlus } from "lucide-react";
import { signupSchema, type SignupInput } from "@/lib/validations";
import { signUpAction } from "@/app/actions/auth";
import { GoogleAuthButton } from "@/components/google-auth-button";
import { TIMEZONES, slugify } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function SignupForm() {
  const [serverError, setServerError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors },
  } = useForm<SignupInput>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      organizationName: "",
      slug: "",
      timezone: "America/Sao_Paulo",
      email: "",
      password: "",
    },
  });

  const onSubmit = (data: SignupInput) => {
    setServerError(null);
    startTransition(async () => {
      const res = await signUpAction(data);
      if (res?.error) {
        setServerError(res.error);
      }
    });
  };

  return (
    <div className="space-y-5">
      <GoogleAuthButton label="Criar conta com Google" />

      <div className="relative">
        <div className="absolute inset-0 flex items-center">
          <span className="w-full border-t border-slate-200 dark:border-slate-800" />
        </div>
        <div className="relative flex justify-center text-xs uppercase">
          <span className="bg-white px-2 text-slate-400 dark:bg-slate-900 dark:text-slate-500">
            ou cadastre com e-mail
          </span>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="organizationName">Nome do negócio / profissional *</Label>
        <Input
          id="organizationName"
          placeholder="Ex.: Studio Dra. Ana"
          {...register("organizationName", {
            onChange: (e) => {
              setValue("slug", slugify(e.target.value), { shouldValidate: false });
            },
          })}
        />
        {errors.organizationName && (
          <p className="text-xs text-red-600">{errors.organizationName.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="slug">Link público (/agendar/...) *</Label>
        <Input id="slug" placeholder="studio-dra-ana" {...register("slug")} />
        {errors.slug && (
          <p className="text-xs text-red-600">{errors.slug.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="timezone">Fuso horário *</Label>
        <select
          id="timezone"
          {...register("timezone")}
          className="flex h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        >
          {TIMEZONES.map((tz) => (
            <option key={tz.value} value={tz.value}>
              {tz.label}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="email">E-mail *</Label>
        <Input
          id="email"
          type="email"
          placeholder="voce@empresa.com"
          {...register("email")}
        />
        {errors.email && (
          <p className="text-xs text-red-600">{errors.email.message}</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="password">Senha *</Label>
        <Input
          id="password"
          type="password"
          placeholder="Mínimo 6 caracteres"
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

      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={isPending}>
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <UserPlus className="h-4 w-4" />
        )}
        Criar conta e agenda
      </Button>

      <p className="text-center text-xs text-slate-500">
        Já tem conta?{" "}
        <Link href="/login" className="font-medium text-emerald-700 hover:underline">
          Entrar
        </Link>
      </p>
    </form>
    </div>
  );
}
