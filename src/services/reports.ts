import { categoryById, type TxType } from "../domain/categories.js";
import { parts, type Period } from "../domain/date.js";
import { toUzs } from "../domain/money.js";
import type { Budget } from "../repositories/planning.js";
import type { Total } from "../repositories/transactions.js";

export interface CategorySum {
  id: string;
  amount: number;
  share: number;
}

export interface Report {
  period: Period;
  expense: number;
  income: number;
  categories: CategorySum[];
  /** Grafik ustunlari: oylik hisobotda kunlar, yillikda oylar. */
  series: { label: string; expense: number; income: number }[];
  /** Kurs yo'qligi sababli hisobga kirmagan dollarli yozuvlar bor. */
  usdSkipped: boolean;
  usdRate: number | null;
}

const MONTH_SHORT = ["Yan", "Fev", "Mar", "Apr", "May", "Iyn", "Iyl", "Avg", "Sen", "Okt", "Noy", "Dek"];

/** Barcha summalar so'mga o'girilgan holda. */
export function buildReport(period: Period, totals: Total[], usdRate: number | null): Report {
  const sums: Record<TxType, number> = { expense: 0, income: 0 };
  const categories = new Map<string, number>();
  const bucketCount = period.kind === "year" ? 12 : period.kind === "month" ? parts(period.to).day : 0;
  const series = Array.from({ length: bucketCount }, (_, i) => ({
    label: period.kind === "year" ? MONTH_SHORT[i]! : String(i + 1),
    expense: 0,
    income: 0,
  }));
  let usdSkipped = false;

  for (const total of totals) {
    if (total.currency === "USD" && !usdRate) {
      usdSkipped = true;
      continue;
    }
    const amount = toUzs(total.amount, total.currency, usdRate ?? 0);
    sums[total.type] += amount;
    if (total.type === "expense") categories.set(total.category, (categories.get(total.category) ?? 0) + amount);
    const date = parts(total.date);
    const bucket = series[(period.kind === "year" ? date.month : date.day) - 1];
    if (bucket) bucket[total.type] += amount;
  }

  return {
    period,
    ...sums,
    categories: [...categories]
      .map(([id, amount]) => ({ id, amount, share: sums.expense ? amount / sums.expense : 0 }))
      .sort((a, b) => b.amount - a.amount),
    series,
    usdSkipped,
    usdRate,
  };
}

export interface BudgetStatus {
  category: string;
  limit: number;
  spent: number;
  ratio: number;
}

export function budgetStatus(budgets: Budget[], report: Report): BudgetStatus[] {
  return budgets.map((budget) => {
    const spent = report.categories.find((c) => c.id === budget.category)?.amount ?? 0;
    return { category: budget.category, limit: budget.amount, spent, ratio: spent / budget.amount };
  });
}

export function budgetWarning(status: BudgetStatus): string | undefined {
  const { emoji, name } = categoryById(status.category);
  if (status.ratio >= 1) return `🚨 ${emoji} ${name} limiti tugadi (${Math.round(status.ratio * 100)}%)`;
  if (status.ratio >= 0.8) return `⚠️ ${emoji} ${name} limitining ${Math.round(status.ratio * 100)}% ishlatildi`;
  return undefined;
}
