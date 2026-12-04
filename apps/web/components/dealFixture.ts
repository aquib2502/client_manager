import type { DealDto } from "../lib/dealsApi";

/** A deal in stock, for tests. */
export function dealFixture(over: Partial<DealDto> = {}): DealDto {
  return {
    id: "d1",
    status: "in_stock",
    vehicle: {
      id: "v1",
      regNo: "MH01ZZ0001",
      regNote: null,
      makeModel: "Sample Car",
      regYear: null,
      fuel: null,
      kind: "Car",
      engineNo: null,
      chassisNo: null,
    },
    seller: { clientId: null, name: "Sample Seller", mobile: "9000000001", deleted: false },
    buyer: null,
    buyDate: "2026-11-01",
    buyPrice: 100000,
    sellDate: null,
    sellPrice: null,
    notes: null,
    expensesTotal: 5000,
    costSoFar: 105000,
    profit: null,
    expenseCount: 1,
    attachmentCount: 0,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...over,
  };
}
