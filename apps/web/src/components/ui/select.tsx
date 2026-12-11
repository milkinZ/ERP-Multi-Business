"use client";

import * as React from "react";

import { cn } from "@/lib/utils";
import { usePreferences } from "@/providers/preferences-provider";

function Select({ className, children, "aria-label": ariaLabel, ...props }: React.ComponentProps<"select">) {
  const { t } = usePreferences();
  const localizedChildren = React.Children.map(children, (child) => {
    if (!React.isValidElement<{ children?: React.ReactNode }>(child) || child.type !== "option") {
      return child;
    }

    return typeof child.props.children === "string"
      ? React.cloneElement(child, { children: t(child.props.children) })
      : child;
  });

  return (
    <select
      data-slot="select"
      aria-label={ariaLabel ? t(ariaLabel) : ariaLabel}
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-border bg-card px-3 text-sm text-foreground outline-none transition-colors focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed disabled:opacity-60 aria-invalid:border-destructive",
        className,
      )}
      {...props}
    >
      {localizedChildren}
    </select>
  );
}

export { Select };
