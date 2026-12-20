import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ConfirmDialog } from "@/components/ui/alert-dialog";

vi.mock("@/providers/preferences-provider", () => ({
  usePreferences: () => ({ t: (text: string) => text }),
}));

describe("ConfirmDialog", () => {
  it("closes after confirmation succeeds", async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        trigger={<button type="button">Archive tenant</button>}
        title="Archive tenant?"
        description="The tenant will no longer be active."
        confirmLabel="Archive"
        onConfirm={onConfirm}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Archive tenant" }));
    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(screen.queryByRole("alertdialog")).toBeNull(),
    );
  });

  it("keeps the dialog open and surfaces a failed action", async () => {
    render(
      <ConfirmDialog
        trigger={<button type="button">Archive tenant</button>}
        title="Archive tenant?"
        description="The tenant will no longer be active."
        confirmLabel="Archive"
        onConfirm={() => {
          throw new Error("Permission denied.");
        }}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Archive tenant" }));
    fireEvent.click(await screen.findByRole("button", { name: "Archive" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Permission denied.",
    );
    expect(screen.getByRole("alertdialog")).toBeTruthy();
  });
});
