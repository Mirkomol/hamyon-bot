export type Currency = "UZS" | "USD";

/** Pul har doim butun sonda saqlanadi: so'm uchun so'm, dollar uchun sent. */
const MINOR_UNITS: Record<Currency, number> = { UZS: 1, USD: 100 };

export function toMinor(amount: number, currency: Currency): number {
  return Math.round(amount * MINOR_UNITS[currency]);
}

export function fromMinor(minor: number, currency: Currency): number {
  return minor / MINOR_UNITS[currency];
}

export function formatMoney(minor: number, currency: Currency): string {
  const value = fromMinor(Math.abs(minor), currency);
  const [whole = "0", fraction] = value.toFixed(currency === "USD" && value % 1 !== 0 ? 2 : 0).split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const number = fraction ? `${grouped}.${fraction}` : grouped;
  const sign = minor < 0 ? "-" : "";
  return currency === "USD" ? `${sign}$${number}` : `${sign}${number} so'm`;
}

/** Istalgan valyutadagi summani so'mga o'giradi. `usdRate` — 1 dollar necha so'm. */
export function toUzs(minor: number, currency: Currency, usdRate: number): number {
  return currency === "UZS" ? minor : Math.round(fromMinor(minor, currency) * usdRate);
}
