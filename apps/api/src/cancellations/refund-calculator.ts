export function cancellationRefund(input: {
  hoursBeforePickup: number;
  fullRefundMinimumHours: number;
  partialRefundMinimumHours: number;
  partialRefundPercentage: number;
  taxableSubtotal: number;
  taxAmount: number;
  securityDeposit: number;
  paidAmount: number;
}) {
  const rentalRefundPercentage =
    input.hoursBeforePickup > input.fullRefundMinimumHours
      ? 100
      : input.hoursBeforePickup >= input.partialRefundMinimumHours
        ? input.partialRefundPercentage
        : 0;
  const rentalAndTaxRefund =
    (input.taxableSubtotal + input.taxAmount) *
    (rentalRefundPercentage / 100);
  const amount = Math.min(
    input.paidAmount,
    roundMoney(rentalAndTaxRefund + input.securityDeposit),
  );

  return { rentalRefundPercentage, amount };
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
