"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { usePreferences } from "@/providers/preferences-provider";

function Input({ className, type, placeholder, "aria-label": ariaLabel, ...props }: React.ComponentProps<"input">) {
  const { t } = usePreferences();

  return (
    <input
      type={type}
      placeholder={placeholder ? t(placeholder) : placeholder}
      aria-label={ariaLabel ? t(ariaLabel) : ariaLabel}
      data-slot="input"
      className={cn(
        "flex h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
