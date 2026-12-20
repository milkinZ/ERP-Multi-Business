"use client";

import React, { type ReactNode, useId } from "react";
import { AlertTriangle, Inbox, LoaderCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/providers/preferences-provider";

type Tone = "neutral" | "success" | "warning" | "danger" | "info";

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  eyebrow?: string;
  title: string;
  description: string;
  actions?: ReactNode;
}) {
  const { t } = usePreferences();

  return (
    <header className="mb-6 border-b border-[var(--border)] pb-6 sm:mb-8 sm:pb-7">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          {eyebrow ? (
            <p className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-[var(--primary)]">
              {t(eyebrow)}
            </p>
          ) : null}
          <h1 className="text-balance text-[1.7rem] font-semibold tracking-[-0.035em] text-[var(--foreground)] sm:text-3xl">
            {t(title)}
          </h1>
          <p className="mt-2 max-w-prose text-sm leading-6 text-[var(--muted-foreground)]">
            {t(description)}
          </p>
        </div>
        {actions ? (
          <div className="flex flex-wrap items-center gap-2">{actions}</div>
        ) : null}
      </div>
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { t } = usePreferences();

  return (
    <section className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--panel-alt)] p-6 sm:p-8">
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--primary-soft)] text-[var(--primary)]">
          <Inbox aria-hidden="true" size={18} />
        </div>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[var(--foreground)]">
            {t(title)}
          </h2>
          <p className="mt-1.5 text-sm leading-6 text-[var(--muted-foreground)]">
            {t(description)}
          </p>
          {action ? <div className="mt-4">{action}</div> : null}
        </div>
      </div>
    </section>
  );
}

export function UnavailableState({
  title,
  description,
  onRetry,
  isRetrying = false,
}: {
  title: string;
  description: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}) {
  const { t } = usePreferences();
  const titleId = useId();

  return (
    <section
      aria-labelledby={titleId}
      aria-busy={isRetrying}
      className="rounded-2xl border border-[var(--border)] bg-[var(--panel)] p-6 sm:p-7"
    >
      <div className="flex items-start gap-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--warning-soft)] text-[var(--warning)]">
          <AlertTriangle aria-hidden="true" size={18} />
        </div>
        <div
          aria-atomic="true"
          aria-live="polite"
          className="min-w-0"
          role="status"
        >
          <h2
            className="mt-1.5 text-base font-semibold text-[var(--foreground)]"
            id={titleId}
          >
            {t(title)}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-[var(--muted-foreground)]">
            {t(description)}
          </p>
        </div>
      </div>
      {onRetry ? (
        <div className="mt-5">
          <Button
            type="button"
            onClick={onRetry}
            disabled={isRetrying}
            aria-busy={isRetrying}
            aria-label={t(isRetrying ? "Retrying…" : "Try again")}
          >
            {isRetrying ? <LoaderCircle aria-hidden="true" className="animate-spin" /> : null}
            {t("Try again")}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

export function StatusBadge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: Tone;
}) {
  return <Badge variant={tone}>{children}</Badge>;
}

export function MetricCard({
  title,
  value,
  detail,
  tone = "info",
}: {
  title: string;
  value: string;
  detail: string;
  tone?: Tone;
}) {
  const { t } = usePreferences();
  const toneClasses: Record<Tone, string> = {
    neutral: "text-[var(--foreground)]",
    success: "text-[var(--success)]",
    warning: "text-[var(--warning)]",
    danger: "text-[var(--danger)]",
    info: "text-[var(--primary)]",
  };

  return (
    <article className="rounded-xl border border-[var(--border)] bg-[var(--panel)] p-4 transition-colors duration-150 hover:border-[var(--primary)]/30 sm:p-5">
      <p className="text-xs font-medium text-[var(--muted-foreground)]">
        {t(title)}
      </p>
      <strong className={`mt-2 block break-words text-2xl font-semibold tracking-tight tabular-nums ${toneClasses[tone]}`}>
        {value}
      </strong>
      <p className="mt-1 text-sm leading-5 text-[var(--muted-foreground)]">
        {t(detail)}
      </p>
    </article>
  );
}

export function SectionHeader({
  title,
  action,
  eyebrow,
}: {
  eyebrow?: string;
  title: string;
  action?: ReactNode;
}) {
  const { t } = usePreferences();

  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? (
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-[var(--primary)]">
            {t(eyebrow)}
          </p>
        ) : null}
        <h2 className="text-balance text-base font-semibold tracking-tight text-[var(--foreground)] sm:text-lg">
          {t(title)}
        </h2>
      </div>
      {action}
    </div>
  );
}
