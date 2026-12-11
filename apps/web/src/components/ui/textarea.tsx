"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { usePreferences } from "@/providers/preferences-provider";

function Textarea({
  className,
  placeholder,
  "aria-label": ariaLabel,
  ...props
}: React.ComponentProps<"textarea">) {
  const { t } = usePreferences();

  return (
    <textarea
      data-slot="textarea"
      placeholder={placeholder ? t(placeholder) : placeholder}
      aria-label={ariaLabel ? t(ariaLabel) : ariaLabel}
      className={cn(
        "flex min-h-24 w-full min-w-0 resize-y rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20",
        className,
      )}
      {...props}
    />
  );
}

export { Textarea };
