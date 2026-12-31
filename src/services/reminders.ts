import { daysBetween, daysInMonth, parts, type IsoDate } from "../domain/date.js";
import type { Debt } from "../repositories/debts.js";
import type { Recurring } from "../repositories/planning.js";
import { periodKey } from "./ledger.js";

/** Muddatga 3 va 1 kun qolganda, shu kuni, keyin har haftada eslatiladi. */
export function debtsToRemind(debts: Debt[], today: IsoDate): { debt: Debt; daysLeft: number }[] {
  return debts.flatMap((debt) => {
    if (!debt.due) return [];
    const daysLeft = daysBetween(today, debt.due);
    const remind = daysLeft === 3 || daysLeft === 1 || daysLeft === 0 || (daysLeft < 0 && (daysLeft === -1 || daysLeft % 7 === 0));
    return remind ? [{ debt, daysLeft }] : [];
  });
}

export function recurringDue(items: Recurring[], today: IsoDate): Recurring[] {
  const { year, month, day } = parts(today);
  const last = daysInMonth(year, month);
  return items.filter((item) => item.done_period !== periodKey(today) && Math.min(item.day, last) <= day);
}
