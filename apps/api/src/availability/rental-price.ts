type RateSet = {
  dailyRate: number;
  weeklyRate: number;
  monthlyRate: number;
};

export type BillingUnits = {
  months: number;
  weeks: number;
  days: number;
  totalDays: number;
};

export function rentalDays(pickupAt: Date, returnAt: Date): number {
  return Math.max(
    1,
    Math.ceil((returnAt.getTime() - pickupAt.getTime()) / 86_400_000),
  );
}

export function calculateTieredRental(
  totalDays: number,
  rates: RateSet,
): { amount: number; units: BillingUnits } {
  if (!Number.isInteger(totalDays) || totalDays < 1) {
    throw new Error("totalDays must be a positive integer");
  }

  const months = Math.floor(totalDays / 30);
  const afterMonths = totalDays % 30;
  const weeks = Math.floor(afterMonths / 7);
  const days = afterMonths % 7;

  return {
    amount: roundMoney(
      months * rates.monthlyRate +
        weeks * rates.weeklyRate +
        days * rates.dailyRate,
    ),
    units: { months, weeks, days, totalDays },
  };
}

export function roundMoney(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}
