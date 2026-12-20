import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ToastProvider, useToast } from "@/providers/toast-provider";

function ToastTrigger() {
  const { toast } = useToast();
  return (
    <button
      type="button"
      onClick={() =>
        toast({
          title: "Changes saved",
          description: "Tenant settings were updated.",
          variant: "success",
        })
      }
    >
      Save
    </button>
  );
}

describe("ToastProvider", () => {
  it("announces notifications in the shared viewport", () => {
    render(
      <ToastProvider>
        <ToastTrigger />
      </ToastProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Save" }));

    expect(screen.getByRole("region", { name: "Notifications" })).toBeTruthy();
    expect(screen.getByRole("status")).toHaveTextContent("Changes saved");
    expect(
      screen.getByText("Tenant settings were updated."),
    ).toBeTruthy();
  });
});
