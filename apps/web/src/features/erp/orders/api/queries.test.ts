import { beforeEach, describe, expect, it, vi } from "vitest";

import { apiRequest } from "@/lib/api/client";
import { getOrders } from "./queries";

vi.mock("@/lib/api/client", () => ({
  apiRequest: vi.fn(),
}));

describe("getOrders", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("serializes server-side order filters and pagination", async () => {
    vi.mocked(apiRequest).mockResolvedValue({} as never);

    await getOrders("access-token", {
      status: "COMPLETED",
      paymentStatus: "FAILED",
      outletId: "outlet-a",
      skip: 20,
      take: 10,
      search: "ORD-100",
      fromDate: "2026-01-01",
      toDate: "2026-01-31",
      sortBy: "orderNumber",
      sortOrder: "asc",
    });

    expect(apiRequest).toHaveBeenCalledWith(
      "/salesOrders?status=COMPLETED&paymentStatus=FAILED&outletId=outlet-a&skip=20&take=10&search=ORD-100&fromDate=2026-01-01&toDate=2026-01-31&sortBy=orderNumber&sortOrder=asc",
      { headers: { Authorization: "Bearer access-token" } },
    );
  });
});
