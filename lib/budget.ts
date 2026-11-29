import type {
  BudgetSummary,
  ExpenseCategory,
  ExpenseItem,
  Trip,
} from "@/types/pockettrip";

export type { BudgetSummary } from "@/types/pockettrip";

export function sanitizeAmount(value: unknown): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return 0;
  }
  const rounded = Math.round(value);
  return rounded === 0 ? 0 : rounded;
}

export function calculateTotalSpent(
  expenses: readonly ExpenseItem[],
  tripId?: string
): number {
  if (!Array.isArray(expenses)) {
    return 0;
  }
  let total = 0;
  for (const expense of expenses) {
    if (!expense || typeof expense !== "object") {
      continue;
    }
    if (tripId !== undefined && expense.tripId !== tripId) {
      continue;
    }
    total += sanitizeAmount(expense.amountInBase ?? expense.amount);
  }
  return total === 0 ? 0 : total;
}

export function calculateRemainingBalance(
  totalBudget: number,
  totalSpent: number
): number {
  const diff = sanitizeAmount(totalBudget) - sanitizeAmount(totalSpent);
  return diff === 0 ? 0 : diff;
}

export function calculateBudgetSummary(
  trip: Pick<Trip, "id" | "totalBudget">,
  expenses: readonly ExpenseItem[]
): BudgetSummary {
  const totalBudget = sanitizeAmount(trip.totalBudget);
  const totalSpent = calculateTotalSpent(expenses, trip.id);
  const remainingBalance = calculateRemainingBalance(totalBudget, totalSpent);

  const computedPercentage =
    totalBudget === 0
      ? totalSpent > 0
        ? 100
        : 0
      : Math.round((totalSpent / totalBudget) * 100);
  const rawPercentage = computedPercentage === 0 ? 0 : computedPercentage;
  const spentPercentage = Math.min(100, Math.max(0, rawPercentage));
  const isOverBudget = totalSpent > totalBudget;
  const isNearLimit = !isOverBudget && totalBudget > 0 && rawPercentage >= 80;

  return {
    totalBudget,
    totalSpent,
    remainingBalance,
    spentPercentage,
    rawPercentage,
    isOverBudget,
    isNearLimit,
  };
}

export function calculateCategoryBreakdown(
  expenses: readonly ExpenseItem[],
  tripId?: string
): Record<ExpenseCategory, number> {
  const breakdown: Record<ExpenseCategory, number> = {
    food: 0,
    hotel: 0,
    transport: 0,
    ticket: 0,
    shopping: 0,
    other: 0,
  };

  if (!Array.isArray(expenses)) {
    return breakdown;
  }

  for (const expense of expenses) {
    if (!expense || typeof expense !== "object") {
      continue;
    }
    if (tripId !== undefined && expense.tripId !== tripId) {
      continue;
    }
    const amount = sanitizeAmount(expense.amountInBase ?? expense.amount);
    const categoryKey: ExpenseCategory =
      typeof expense.category === "string" &&
      Object.prototype.hasOwnProperty.call(breakdown, expense.category)
        ? expense.category
        : "other";
    breakdown[categoryKey] += amount;
  }

  return breakdown;
}
