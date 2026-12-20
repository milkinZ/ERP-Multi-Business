"use client";

import * as React from "react";
import { CheckCircle, Info, TriangleAlert, X, XCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const toastVariants = {
  info: {
    icon: Info,
    className: "border-[var(--border)]",
  },
  success: {
    icon: CheckCircle,
    className: "border-[var(--success)]/30",
  },
  warning: {
    icon: TriangleAlert,
    className: "border-[var(--warning)]/30",
  },
  danger: {
    icon: XCircle,
    className: "border-[var(--danger)]/30",
  },
} as const;

function Toast({
  title,
  description,
  variant = "info",
  duration = 5000,
  onDismiss,
  dismissLabel = "Dismiss notification",
  className,
}: {
  title: string;
  description?: string;
  variant?: keyof typeof toastVariants;
  duration?: number;
  onDismiss?: () => void;
  dismissLabel?: string;
  className?: string;
}) {
  React.useEffect(() => {
    if (!onDismiss || duration <= 0) return;
    const timer = window.setTimeout(onDismiss, duration);
    return () => window.clearTimeout(timer);
  }, [duration, onDismiss]);

  const { icon: Icon, className: variantClassName } = toastVariants[variant];
  const isUrgent = variant === "danger";

  return (
    <div
      data-slot="toast"
      role={isUrgent ? "alert" : "status"}
      aria-live={isUrgent ? "assertive" : "polite"}
      className={cn(
        "flex w-full max-w-sm items-start gap-3 rounded-xl border bg-card p-4 text-foreground shadow-[var(--shadow-menu)]",
        variantClassName,
        className,
      )}
    >
      <Icon aria-hidden="true" size={18} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {description ? (
          <p className="mt-1 text-sm leading-5 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {onDismiss ? (
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={dismissLabel}
          onClick={onDismiss}
          className="-mr-1 -mt-1"
        >
          <X aria-hidden="true" size={16} />
        </Button>
      ) : null}
    </div>
  );
}

function ToastViewport({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="toast-viewport"
      role="region"
      aria-label="Notifications"
      className={cn(
        "fixed bottom-4 right-4 z-[100] flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2",
        className,
      )}
      {...props}
    />
  );
}

export { Toast, ToastViewport };
