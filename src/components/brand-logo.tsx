import * as React from "react";
import { cn } from "@/lib/utils";

interface BrandMarkProps {
  className?: string;
  size?: "sm" | "md" | "lg";
  /** When true, adapts to tenant --brand-primary / --brand-on-primary tokens */
  useBrandTokens?: boolean;
}

const sizeMap = {
  sm: "h-7 w-7 rounded-md",
  md: "h-9 w-9 rounded-lg",
  lg: "h-11 w-11 rounded-xl",
};

/**
 * Bespoke architectural time-block monogram for AgendaFlow.
 * Represents non-overlapping slot cadence with Swiss-grid precision.
 */
export function BrandMark({
  className,
  size = "md",
  useBrandTokens = false,
}: BrandMarkProps) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center shadow-xs",
        sizeMap[size],
        !useBrandTokens && "bg-[#0f172a] text-[#f8fafc] ring-1 ring-slate-800/80 dark:bg-[#f8fafc] dark:text-[#0f172a] dark:ring-slate-300/30",
        className
      )}
      style={
        useBrandTokens
          ? {
              backgroundColor: "var(--brand-primary)",
              color: "var(--brand-on-primary)",
            }
          : undefined
      }
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 32 32"
        fill="none"
        className="h-[62%] w-[62%]"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="3" y="5" width="11" height="4.5" rx="1.5" fill="currentColor" />
        <rect
          x="16"
          y="5"
          width="13"
          height="4.5"
          rx="1.5"
          fill={useBrandTokens ? "currentColor" : "#10b981"}
          fillOpacity={useBrandTokens ? 0.65 : 1}
        />
        <rect x="3" y="13.5" width="18" height="4.5" rx="1.5" fill="currentColor" />
        <rect
          x="23"
          y="13.5"
          width="6"
          height="4.5"
          rx="1.5"
          fill="currentColor"
          fillOpacity="0.32"
        />
        <rect
          x="3"
          y="22"
          width="7.5"
          height="4.5"
          rx="1.5"
          fill="currentColor"
          fillOpacity="0.32"
        />
        <rect x="12.5" y="22" width="16.5" height="4.5" rx="1.5" fill="currentColor" />
      </svg>
    </span>
  );
}

export function BrandWordmark({
  subtitle = "Agendamento Online",
  className,
}: {
  subtitle?: string | null;
  className?: string;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark size="md" />
      <span className="flex flex-col leading-none">
        <span className="text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          Agenda<span className="font-medium opacity-75">Flow</span>
        </span>
        {subtitle && (
          <span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
            {subtitle}
          </span>
        )}
      </span>
    </span>
  );
}
