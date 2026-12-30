import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ActivityTimeline } from "@/components/data-display/patterns";

describe("ActivityTimeline", () => {
  it("renders timestamped backend events in an accessible list", () => {
    render(
      <ActivityTimeline
        label="Transfer activity"
        items={[
          {
            id: "created",
            title: "Transfer created",
            time: "2026-12-14T08:00:00.000Z",
            status: "complete",
          },
          {
            id: "receipt-1",
            title: "Receipt recorded",
            time: "2026-12-14T09:00:00.000Z",
            description: <span>10 items received</span>,
            status: "complete",
          },
        ]}
      />,
    );

    expect(
      screen.getByRole("list", { name: "Transfer activity" }),
    ).toBeTruthy();
    expect(screen.getByText("Transfer created")).toBeTruthy();
    expect(screen.getByText("Receipt recorded")).toBeTruthy();
    expect(screen.getByText("10 items received")).toBeTruthy();
  });

  it("formats event timestamps using the supplied locale", () => {
    const time = "2026-12-14T08:00:00.000Z";
    const formatted = new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(time));

    render(
      <ActivityTimeline
        locale="id-ID"
        items={[{ id: "created", title: "Transfer created", time }]}
      />,
    );

    expect(screen.getByText(formatted)).toBeTruthy();
  });
});
