import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { UnavailableState } from "@/components/data-display/states";

describe("UnavailableState", () => {
  it("announces the error and invokes its recovery action", () => {
    const onRetry = vi.fn();

    render(
      <UnavailableState
        title="Unable to load orders"
        description="The Orders API could not be reached."
        onRetry={onRetry}
      />,
    );

    expect(screen.getByRole("status").textContent).toContain(
      "Tidak dapat memuat pesanan",
    );
    fireEvent.click(screen.getByRole("button", { name: "Coba lagi" }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it("disables retry and announces progress while refetching", () => {
    render(
      <UnavailableState
        title="Unable to load orders"
        description="The Orders API could not be reached."
        onRetry={() => undefined}
        isRetrying
      />,
    );

    const retryButton = screen.getByRole("button", { name: "Mencoba lagi…" });
    expect(retryButton).toBeDisabled();
    expect(retryButton).toHaveTextContent("Coba lagi");
  });
});
