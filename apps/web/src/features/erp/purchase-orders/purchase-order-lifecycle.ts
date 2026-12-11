import type { PurchaseOrderStatus } from "@/features/erp/purchase-orders/api/queries";

export const purchaseOrderStatusTransitions: Record<
  PurchaseOrderStatus,
  readonly PurchaseOrderStatus[]
> = {
  DRAFT: ["PENDING"],
  PENDING: ["APPROVED", "REJECTED"],
  APPROVED: [],
  PARTIALLY_RECEIVED: [],
  RECEIVED: ["COMPLETED"],
  REJECTED: [],
  CANCELLED: [],
  COMPLETED: [],
};

export const cancellablePurchaseOrderStatuses: readonly PurchaseOrderStatus[] =
  ["DRAFT", "PENDING", "APPROVED", "PARTIALLY_RECEIVED", "REJECTED"];

export function purchaseOrderTransitionLabel(status: PurchaseOrderStatus) {
  switch (status) {
    case "PENDING":
      return "Submit";
    case "APPROVED":
      return "Approve";
    case "REJECTED":
      return "Reject";
    case "COMPLETED":
      return "Complete";
    default:
      return `Move to ${status}`;
  }
}
