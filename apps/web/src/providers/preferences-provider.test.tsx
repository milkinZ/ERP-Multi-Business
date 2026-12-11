import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { PreferenceSwitches } from "@/components/layout/preference-switches";
import { PreferencesProvider } from "@/providers/preferences-provider";

describe("display preferences", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.lang = "id";
    document.documentElement.dataset.theme = "system";
  });

  it("switches and persists the interface language and theme", async () => {
    const user = userEvent.setup();
    render(
      <PreferencesProvider>
        <PreferenceSwitches />
      </PreferencesProvider>,
    );

    await user.click(await screen.findByRole("button", { name: "Beralih ke bahasa Inggris" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(window.localStorage.getItem("nuraerp-locale")).toBe("en");

    await user.click(screen.getByRole("button", { name: "Switch to dark theme" }));
    await waitFor(() => expect(document.documentElement.dataset.theme).toBe("dark"));
    expect(window.localStorage.getItem("nuraerp-theme")).toBe("dark");
  });
});
