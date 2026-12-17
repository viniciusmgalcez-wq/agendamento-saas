"use client";

import { useTransition } from "react";
import { Loader2, LogOut } from "lucide-react";
import { signOutAction } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SignOutButtonProps {
  label?: string;
  hideLabelOnMobile?: boolean;
  variant?: "outline" | "ghost" | "destructive";
  size?: "sm" | "default";
  className?: string;
}

export function SignOutButton({
  label = "Sair",
  hideLabelOnMobile = false,
  variant = "outline",
  size = "sm",
  className,
}: SignOutButtonProps) {
  const [isPending, startTransition] = useTransition();

  const handleSignOut = () => {
    startTransition(async () => {
      await signOutAction();
    });
  };

  return (
    <Button
      type="button"
      variant={variant}
      size={size}
      onClick={handleSignOut}
      disabled={isPending}
      aria-label="Sair da conta"
      data-testid="sign-out-button"
      className={cn(
        "hover:border-red-300 hover:bg-red-50 hover:text-red-700 dark:hover:border-red-800 dark:hover:bg-red-950/60 dark:hover:text-red-300",
        className
      )}
    >
      {isPending ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
      )}
      <span className={hideLabelOnMobile ? "hidden sm:inline" : undefined}>
        {isPending ? "Saindo..." : label}
      </span>
    </Button>
  );
}
