"use client";

import { useEffect, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const isDark = document.documentElement.classList.contains("dark");
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setTheme(isDark ? "dark" : "light");
    setMounted(true);
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      localStorage.setItem("agendaflow-theme", next);
    } catch {
      // ignore storage restrictions
    }
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={toggleTheme}
      className={className}
      aria-label={
        mounted && theme === "dark"
          ? "Alternar para tema claro"
          : "Alternar para tema escuro"
      }
      aria-pressed={mounted ? theme === "dark" : undefined}
      title={mounted && theme === "dark" ? "Tema claro" : "Tema escuro"}
      data-testid="theme-toggle"
    >
      {mounted && theme === "dark" ? (
        <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="h-4 w-4 text-slate-600 dark:text-slate-300" aria-hidden="true" />
      )}
    </Button>
  );
}
