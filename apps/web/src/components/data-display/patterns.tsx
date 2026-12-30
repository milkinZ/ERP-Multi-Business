import * as React from "react";
import { CheckCircle2 } from "lucide-react";

import { cn } from "@/lib/utils";

type DescriptionEntry = {
  id: string;
  label: React.ReactNode;
  value: React.ReactNode;
  className?: string;
};

function DescriptionList({
  items,
  columns = 2,
  className,
}: {
  items: readonly DescriptionEntry[];
  columns?: 1 | 2 | 3;
  className?: string;
}) {
  const columnClass = {
    1: "sm:grid-cols-1",
    2: "sm:grid-cols-2",
    3: "sm:grid-cols-2 lg:grid-cols-3",
  }[columns];

  return (
    <dl
      className={cn(
        "grid gap-x-6 gap-y-4",
        columnClass,
        className,
      )}
    >
      {items.map((item) => (
        <div key={item.id} className={cn("min-w-0", item.className)}>
          <dt className="text-xs font-medium text-muted-foreground">
            {item.label}
          </dt>
          <dd className="mt-1 break-words text-sm text-foreground">
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function MobileDataList<T>({
  label,
  items,
  getItemId,
  renderItem,
  className,
}: {
  label: string;
  items: readonly T[];
  getItemId: (item: T) => string;
  renderItem: (item: T) => React.ReactNode;
  className?: string;
}) {
  return (
    <section
      aria-label={label}
      className={cn("space-y-3 md:hidden", className)}
    >
      {items.map((item) => (
        <article
          key={getItemId(item)}
          className="rounded-xl border border-border bg-card p-4"
        >
          {renderItem(item)}
        </article>
      ))}
    </section>
  );
}

type TimelineEntry = {
  id: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  time: string;
  status?: "current" | "complete" | "upcoming";
};

function ActivityTimeline({
  label = "Activity timeline",
  locale,
  items,
  className,
}: {
  label?: string;
  locale?: string;
  items: readonly TimelineEntry[];
  className?: string;
}) {
  return (
    <ol
      aria-label={label}
      className={cn("space-y-0", className)}
    >
      {items.map((item, index) => {
        const isComplete = item.status === "complete";
        const isCurrent = item.status === "current";
        const timestamp = new Date(item.time);
        const formattedTime = Number.isNaN(timestamp.getTime())
          ? item.time
          : new Intl.DateTimeFormat(locale, {
              dateStyle: "medium",
              timeStyle: "short",
            }).format(timestamp);

        return (
          <li key={item.id} className="relative flex gap-3 pb-5 last:pb-0">
            {index < items.length - 1 ? (
              <span
                aria-hidden="true"
                className="absolute left-[0.6875rem] top-6 h-[calc(100%-1rem)] w-px bg-border"
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                "relative z-10 mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full border bg-card",
                isComplete && "border-success bg-success text-white",
                isCurrent && "border-primary text-primary",
                !isComplete && !isCurrent && "border-border text-muted-foreground",
              )}
            >
              {isComplete ? <CheckCircle2 size={16} /> : null}
              {isCurrent ? (
                <span className="size-2 rounded-full bg-primary" />
              ) : null}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="text-sm font-medium text-foreground">
                  {item.title}
                </p>
                <time
                  dateTime={item.time}
                  className="text-xs tabular-nums text-muted-foreground"
                >
                  {formattedTime}
                </time>
              </div>
              {item.description ? (
                <p className="mt-1 text-sm leading-5 text-muted-foreground">
                  {item.description}
                </p>
              ) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export { ActivityTimeline, DescriptionList, MobileDataList };
