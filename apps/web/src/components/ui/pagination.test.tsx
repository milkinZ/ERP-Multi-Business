import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { Pagination } from "@/components/ui/pagination";

describe("Pagination", () => {
  it("hides pagination when the page count is one", () => {
    render(<Pagination page={1} pageCount={1} onPageChange={() => {}} />);

    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
  });

  it("shows pagination when the page count is greater than one", () => {
    render(<Pagination page={1} pageCount={2} onPageChange={() => {}} />);

    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
    expect(screen.getByText("2")).toBeTruthy();
  });

  it("hides cursor pagination when the first page has no next page", () => {
    render(
      <Pagination
        page={1}
        hasNextPage={false}
        onPageChange={() => {}}
      />,
    );

    expect(screen.queryByRole("navigation", { name: "Pagination" })).toBeNull();
  });

  it("shows cursor pagination when another page exists", () => {
    render(
      <Pagination
        page={1}
        hasNextPage
        onPageChange={() => {}}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
  });

  it("keeps cursor pagination on a later last page", () => {
    render(
      <Pagination
        page={2}
        hasNextPage={false}
        onPageChange={() => {}}
      />,
    );

    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});
