import * as React from "react";
import { AlertCircle, CircleCheck, Info, TriangleAlert } from "lucide-react";

import { cn } from "@/lib/utils";

const alertVariants = {
  info: {
    icon: Info,
    className: "border-[var(--platform)]/25 bg-[var(--platform-soft)]",
  },
  success: {
    icon: CircleCheck,
    className: "border-[var(--success)]/25 bg-[var(--success-soft)]",
  },
  warning: {
    icon: TriangleAlert,
    className: "border-[var(--warning)]/25 bg-[var(--warning-soft)]",
  },
  danger: {
    icon: AlertCircle,
    className: "border-[var(--danger)]/25 bg-[var(--danger-soft)]",
  },
} as const;

function Alert({
  variant = "info",
  title,
  className,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  variant?: keyof typeof alertVariants;
  title?: React.ReactNode;
}) {
  const { icon: Icon, className: variantClassName } = alertVariants[variant];
  const isUrgent = variant === "danger";

  return (
    <div
      data-slot="alert"
      role={isUrgent ? "alert" : "status"}
      aria-live={isUrgent ? "assertive" : "polite"}
      className={cn(
        "flex items-start gap-3 rounded-lg border p-4 text-sm text-foreground",
        variantClassName,
        className,
      )}
      {...props}
    >
      <Icon aria-hidden="true" className="mt-0.5 shrink-0" size={18} />
      <div className="min-w-0">
        {title ? <p className="font-semibold">{title}</p> : null}
        {children ? (
          <div className={cn(title && "mt-1", "leading-5 text-muted-foreground")}>
            {children}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export { Alert, alertVariants };
