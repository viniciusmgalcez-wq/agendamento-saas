import Link from "next/link";
import { CalendarCheck, ArrowLeft } from "lucide-react";
import { isSupabaseConfigured } from "@/lib/env";
import { LoginForm } from "@/components/login-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export default function LoginPage() {
  const demoMode = !isSupabaseConfigured();

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12">
      <div className="mb-6 w-full max-w-md">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Voltar para o início
        </Link>
      </div>

      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs">
            <CalendarCheck className="h-6 w-6" />
          </div>
          <CardTitle className="text-xl">Acessar AgendaFlow</CardTitle>
          <CardDescription>
            Gerencie sua agenda, serviços e disponibilidade multi-tenant.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <LoginForm demoMode={demoMode} />
        </CardContent>
      </Card>
    </div>
  );
}
