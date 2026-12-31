/** Sanalar "YYYY-MM-DD" ko'rinishida, foydalanuvchi vaqt mintaqasi bo'yicha saqlanadi. */
export type IsoDate = string;

export const MONTHS = [
  "yanvar", "fevral", "mart", "aprel", "may", "iyun",
  "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr",
] as const;

export function todayIn(timeZone: string, now: Date = new Date()): IsoDate {
  return new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function hourIn(timeZone: string, now: Date = new Date()): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone, hour: "2-digit", hourCycle: "h23" }).format(now));
}

export function makeDate(year: number, month: number, day: number): IsoDate {
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

export function parts(date: IsoDate): { year: number; month: number; day: number } {
  const [year = 0, month = 0, day = 0] = date.split("-").map(Number);
  return { year, month, day };
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const { year, month, day } = parts(date);
  return makeDate(year, month, day + days);
}

export function daysBetween(from: IsoDate, to: IsoDate): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function formatDate(date: IsoDate): string {
  const { year, month, day } = parts(date);
  return `${day}-${MONTHS[month - 1]} ${year}`;
}

export type PeriodKind = "day" | "month" | "year";

export interface Period {
  kind: PeriodKind;
  from: IsoDate;
  to: IsoDate;
  title: string;
}

/** `offset`: 0 — joriy davr, -1 — oldingisi va hokazo. */
export function periodOf(kind: PeriodKind, today: IsoDate, offset = 0): Period {
  const { year, month } = parts(today);
  if (kind === "day") {
    const date = addDays(today, offset);
    return { kind, from: date, to: date, title: formatDate(date) };
  }
  if (kind === "month") {
    const from = makeDate(year, month + offset, 1);
    const p = parts(from);
    return {
      kind,
      from,
      to: makeDate(p.year, p.month, daysInMonth(p.year, p.month)),
      title: `${MONTHS[p.month - 1]} ${p.year}`,
    };
  }
  const y = year + offset;
  return { kind, from: makeDate(y, 1, 1), to: makeDate(y, 12, 31), title: `${y}-yil` };
}
