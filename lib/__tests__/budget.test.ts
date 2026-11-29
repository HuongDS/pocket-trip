import { describe, expect, it } from "vitest";
import {
  calculateBudgetSummary,
  calculateCategoryBreakdown,
  calculateRemainingBalance,
  calculateTotalSpent,
  sanitizeAmount,
} from "@/lib/budget";
import type { ExpenseCategory, ExpenseItem } from "@/types/pockettrip";

function makeExpense(overrides: Partial<ExpenseItem> = {}): ExpenseItem {
  return {
    id: "exp-1",
    tripId: "trip-1",
    amount: 100_000,
    currency: "VND",
    amountInBase: 100_000,
    category: "food",
    date: "2026-12-10",
    createdAt: "2026-11-23T00:00:00.000Z",
    ...overrides,
  };
}

describe("lib/budget.ts", () => {
  describe("sanitizeAmount", () => {
    it("returns valid non-negative integers unchanged", () => {
      expect(sanitizeAmount(0)).toBe(0);
      expect(sanitizeAmount(1_500_000)).toBe(1_500_000);
    });

    it("normalizes -0 and rounds non-negative floats", () => {
      expect(Object.is(sanitizeAmount(-0), 0)).toBe(true);
      expect(sanitizeAmount(-0.4)).toBe(0);
      expect(sanitizeAmount(1250.4)).toBe(1250);
      expect(sanitizeAmount(1250.5)).toBe(1251);
    });

    it("returns 0 for negative, non-finite, or non-number values", () => {
      expect(sanitizeAmount(-100)).toBe(0);
      expect(sanitizeAmount(Number.NaN)).toBe(0);
      expect(sanitizeAmount(Number.POSITIVE_INFINITY)).toBe(0);
      expect(sanitizeAmount(Number.NEGATIVE_INFINITY)).toBe(0);
      expect(sanitizeAmount(null)).toBe(0);
      expect(sanitizeAmount(undefined)).toBe(0);
      expect(sanitizeAmount("50000")).toBe(0);
    });
  });

  describe("calculateTotalSpent", () => {
    it("returns 0 for an empty expense list", () => {
      expect(calculateTotalSpent([])).toBe(0);
      expect(calculateTotalSpent([], "trip-1")).toBe(0);
    });

    it("sums across all trips when tripId is omitted and isolates when tripId is provided", () => {
      const expenses: ExpenseItem[] = [
        makeExpense({ id: "e1", tripId: "trip-1", amount: 200_000, amountInBase: 200_000 }),
        makeExpense({ id: "e2", tripId: "trip-1", amount: 300_000, amountInBase: 300_000 }),
        makeExpense({ id: "e3", tripId: "trip-2", amount: 450_000, amountInBase: 450_000 }),
      ];

      expect(calculateTotalSpent(expenses)).toBe(950_000);
      expect(calculateTotalSpent(expenses, "trip-1")).toBe(500_000);
      expect(calculateTotalSpent(expenses, "trip-2")).toBe(450_000);
      expect(calculateTotalSpent(expenses, "missing")).toBe(0);
      expect(calculateTotalSpent(expenses, "")).toBe(0);
    });

    it("ignores corrupt amounts without poisoning the sum", () => {
      const expenses: ExpenseItem[] = [
        makeExpense({ id: "e1", amountInBase: 200_000 }),
        makeExpense({ id: "e2", amountInBase: Number.NaN }),
        makeExpense({ id: "e3", amountInBase: Number.POSITIVE_INFINITY }),
        makeExpense({ id: "e4", amountInBase: -50_000 }),
        makeExpense({ id: "e5", amountInBase: 100_000 }),
      ];

      expect(calculateTotalSpent(expenses)).toBe(300_000);
    });

    it("uses amountInBase directly and falls back to amount only when amountInBase is nullish", () => {
      const expenses: ExpenseItem[] = [
        makeExpense({ id: "e1", amount: 100, amountInBase: 250_000 }),
        makeExpense({ id: "e2", amount: 50_000, amountInBase: 0 }),
        makeExpense({
          id: "e3",
          amount: 80_000,
          amountInBase: undefined as unknown as number,
        }),
        makeExpense({ id: "e4", amount: 80_000, amountInBase: Number.NaN }),
      ];

      expect(calculateTotalSpent([expenses[0]])).toBe(250_000);
      expect(calculateTotalSpent([expenses[1]])).toBe(0);
      expect(calculateTotalSpent([expenses[2]])).toBe(80_000);
      expect(calculateTotalSpent([expenses[3]])).toBe(0);
    });

    it("safely skips null or undefined elements in dirty expense arrays without throwing", () => {
      const dirtyExpenses = [
        null,
        undefined,
        makeExpense({ id: "e1", tripId: "trip-1", amountInBase: 120_000, category: "food" }),
        null,
      ] as unknown as ExpenseItem[];

      expect(calculateTotalSpent(dirtyExpenses)).toBe(120_000);
      expect(calculateTotalSpent(dirtyExpenses, "trip-1")).toBe(120_000);
      expect(calculateCategoryBreakdown(dirtyExpenses, "trip-1")).toEqual({
        food: 120_000,
        hotel: 0,
        transport: 0,
        ticket: 0,
        shopping: 0,
        other: 0,
      });

      const onlyNullish = [null, undefined] as unknown as ExpenseItem[];
      expect(calculateTotalSpent(onlyNullish)).toBe(0);
      expect(calculateCategoryBreakdown(onlyNullish)).toEqual({
        food: 0,
        hotel: 0,
        transport: 0,
        ticket: 0,
        shopping: 0,
        other: 0,
      });
    });
  });

  describe("calculateRemainingBalance", () => {
    it("computes positive, zero, and negative over-budget balances", () => {
      expect(calculateRemainingBalance(6_500_000, 3_100_000)).toBe(3_400_000);
      expect(Object.is(calculateRemainingBalance(1_000_000, 1_000_000), 0)).toBe(true);
      expect(calculateRemainingBalance(1_000_000, 1_250_000)).toBe(-250_000);
    });

    it("handles zero budget and corrupt inputs safely", () => {
      expect(Object.is(calculateRemainingBalance(0, 0), 0)).toBe(true);
      expect(calculateRemainingBalance(0, 350_000)).toBe(-350_000);
      expect(calculateRemainingBalance(Number.NaN, 100_000)).toBe(-100_000);
    });
  });

  describe("calculateBudgetSummary", () => {
    it("handles zero expenses and under-80% spending", () => {
      const zeroSummary = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 5_000_000 },
        []
      );
      expect(zeroSummary).toEqual({
        totalBudget: 5_000_000,
        totalSpent: 0,
        remainingBalance: 5_000_000,
        spentPercentage: 0,
        rawPercentage: 0,
        isOverBudget: false,
        isNearLimit: false,
      });

      const underLimit = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 1_000_000 },
        [makeExpense({ amountInBase: 790_000 })]
      );
      expect(underLimit.rawPercentage).toBe(79);
      expect(underLimit.spentPercentage).toBe(79);
      expect(underLimit.isNearLimit).toBe(false);
      expect(underLimit.isOverBudget).toBe(false);
    });

    it("flags near limit at >= 80% and 100% exact without flagging over-budget", () => {
      const eightyPercent = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 1_000_000 },
        [makeExpense({ amountInBase: 800_000 })]
      );
      expect(eightyPercent.rawPercentage).toBe(80);
      expect(eightyPercent.isNearLimit).toBe(true);
      expect(eightyPercent.isOverBudget).toBe(false);

      const exactLimit = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 1_000_000 },
        [makeExpense({ amountInBase: 1_000_000 })]
      );
      expect(exactLimit.remainingBalance).toBe(0);
      expect(exactLimit.spentPercentage).toBe(100);
      expect(exactLimit.rawPercentage).toBe(100);
      expect(exactLimit.isNearLimit).toBe(true);
      expect(exactLimit.isOverBudget).toBe(false);
    });

    it("detects slight and large over-budget states accurately", () => {
      const slightOver = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 1_000_000 },
        [makeExpense({ amountInBase: 1_001_000 })]
      );
      expect(slightOver.rawPercentage).toBe(100);
      expect(slightOver.spentPercentage).toBe(100);
      expect(slightOver.remainingBalance).toBe(-1_000);
      expect(slightOver.isOverBudget).toBe(true);
      expect(slightOver.isNearLimit).toBe(false);

      const largeOver = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 1_000_000 },
        [makeExpense({ amountInBase: 1_750_000 })]
      );
      expect(largeOver.rawPercentage).toBe(175);
      expect(largeOver.spentPercentage).toBe(100);
      expect(largeOver.remainingBalance).toBe(-750_000);
      expect(largeOver.isOverBudget).toBe(true);
      expect(largeOver.isNearLimit).toBe(false);
    });

    it("handles zero budget with and without expenses", () => {
      const zeroBoth = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 0 },
        []
      );
      expect(zeroBoth).toEqual({
        totalBudget: 0,
        totalSpent: 0,
        remainingBalance: 0,
        spentPercentage: 0,
        rawPercentage: 0,
        isOverBudget: false,
        isNearLimit: false,
      });

      const zeroBudgetWithSpent = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 0 },
        [makeExpense({ amountInBase: 200_000 })]
      );
      expect(zeroBudgetWithSpent).toEqual({
        totalBudget: 0,
        totalSpent: 200_000,
        remainingBalance: -200_000,
        spentPercentage: 100,
        rawPercentage: 100,
        isOverBudget: true,
        isNearLimit: false,
      });
    });

    it("isolates by trip.id and omits any daily allowance fields", () => {
      const summary = calculateBudgetSummary(
        { id: "trip-1", totalBudget: 2_000_000 },
        [
          makeExpense({ id: "e1", tripId: "trip-1", amountInBase: 300_000 }),
          makeExpense({ id: "e2", tripId: "trip-2", amountInBase: 900_000 }),
        ]
      );

      expect(summary.totalSpent).toBe(300_000);
      expect(summary.remainingBalance).toBe(1_700_000);
      const keys = Object.keys(summary);
      expect(keys).not.toContain("dailyAllowance");
      expect(keys).not.toContain("suggestedDailyAllowance");
    });
  });

  describe("calculateCategoryBreakdown", () => {
    it("initializes all 6 categories to 0 when empty", () => {
      expect(calculateCategoryBreakdown([])).toEqual({
        food: 0,
        hotel: 0,
        transport: 0,
        ticket: 0,
        shopping: 0,
        other: 0,
      });
    });

    it("aggregates all 6 categories, isolates tripId, and routes unknown categories to other", () => {
      const expenses: ExpenseItem[] = [
        makeExpense({ id: "e1", tripId: "trip-1", category: "food", amountInBase: 100_000 }),
        makeExpense({ id: "e2", tripId: "trip-1", category: "hotel", amountInBase: 500_000 }),
        makeExpense({ id: "e3", tripId: "trip-1", category: "transport", amountInBase: 200_000 }),
        makeExpense({ id: "e4", tripId: "trip-1", category: "ticket", amountInBase: 80_000 }),
        makeExpense({ id: "e5", tripId: "trip-1", category: "shopping", amountInBase: 120_000 }),
        makeExpense({ id: "e6", tripId: "trip-1", category: "other", amountInBase: 50_000 }),
        makeExpense({
          id: "e7",
          tripId: "trip-1",
          category: "misc" as unknown as ExpenseCategory,
          amountInBase: 30_000,
        }),
        makeExpense({ id: "e8", tripId: "trip-1", category: "food", amountInBase: Number.NaN }),
        makeExpense({ id: "e9", tripId: "trip-2", category: "food", amountInBase: 999_000 }),
      ];

      const breakdown = calculateCategoryBreakdown(expenses, "trip-1");
      expect(breakdown).toEqual({
        food: 100_000,
        hotel: 500_000,
        transport: 200_000,
        ticket: 80_000,
        shopping: 120_000,
        other: 80_000,
      });

      const sumOfBreakdown = Object.values(breakdown).reduce((acc, v) => acc + v, 0);
      expect(sumOfBreakdown).toBe(calculateTotalSpent(expenses, "trip-1"));
    });
  });
});
