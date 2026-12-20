import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { Toast, ToastViewport } from "@/components/ui/toast";

describe("Toast", () => {
  it("provides an accessible notification region and localized dismiss label", () => {
    const onDismiss = vi.fn();
    render(
      <ToastViewport>
        <Toast
          title="Pembaruan tersimpan"
          variant="success"
          onDismiss={onDismiss}
          dismissLabel="Tutup notifikasi"
        />
      </ToastViewport>,
    );

    expect(
      screen.getByRole("region", { name: "Notifications" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Tutup notifikasi" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});
