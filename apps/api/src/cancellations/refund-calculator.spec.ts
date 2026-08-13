import { cancellationRefund } from "./refund-calculator";

const base = {
  fullRefundMinimumHours: 168,
  partialRefundMinimumHours: 48,
  partialRefundPercentage: 75,
  taxableSubtotal: 10_000,
  taxAmount: 1_300,
  securityDeposit: 20_000,
  paidAmount: 31_300,
};

describe("cancellation refund policy", () => {
  it("refunds rental, tax, and deposit more than seven days before pickup", () => {
    expect(
      cancellationRefund({ ...base, hoursBeforePickup: 169 }),
    ).toEqual({ rentalRefundPercentage: 100, amount: 31_300 });
  });

  it("refunds 75% of rental and tax plus the full deposit from two to seven days", () => {
    expect(
      cancellationRefund({ ...base, hoursBeforePickup: 72 }),
    ).toEqual({ rentalRefundPercentage: 75, amount: 28_475 });
  });

  it("refunds only the security deposit inside 48 hours", () => {
    expect(
      cancellationRefund({ ...base, hoursBeforePickup: 47.99 }),
    ).toEqual({ rentalRefundPercentage: 0, amount: 20_000 });
  });
});
