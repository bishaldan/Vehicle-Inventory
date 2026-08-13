import {
  calculateTieredRental,
  rentalDays,
  roundMoney,
} from "./rental-price";

describe("rental price calculations", () => {
  const rates = {
    dailyRate: 6_000,
    weeklyRate: 36_000,
    monthlyRate: 120_000,
  };

  it("charges each started 24-hour rental day", () => {
    const pickup = new Date("2026-08-01T06:00:00.000Z");

    expect(
      rentalDays(pickup, new Date("2026-08-02T06:00:00.000Z")),
    ).toBe(1);
    expect(
      rentalDays(pickup, new Date("2026-08-02T06:00:01.000Z")),
    ).toBe(2);
  });

  it("uses monthly, weekly, and daily blocks", () => {
    expect(calculateTieredRental(39, rates)).toEqual({
      amount: 168_000,
      units: {
        months: 1,
        weeks: 1,
        days: 2,
        totalDays: 39,
      },
    });
  });

  it("keeps currency calculations at two decimal places", () => {
    expect(roundMoney(100.005)).toBe(100.01);
  });

  it("rejects an invalid rental duration", () => {
    expect(() => calculateTieredRental(0, rates)).toThrow(
      "totalDays must be a positive integer",
    );
  });
});
