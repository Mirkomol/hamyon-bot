import type { Currency } from "../domain/money.js";

const UNITS: Record<string, number> = {
  nol: 0, bir: 1, ikki: 2, uch: 3, "to'rt": 4, besh: 5, olti: 6, yetti: 7, sakkiz: 8, "to'qqiz": 9,
  "o'n": 10, yigirma: 20, "o'ttiz": 30, qirq: 40, ellik: 50, oltmish: 60, yetmish: 70, sakson: 80,
  "to'qson": 90,
};
const SCALES: Record<string, number> = {
  ming: 1_000, k: 1_000, mln: 1_000_000, million: 1_000_000, milyon: 1_000_000,
  mlrd: 1_000_000_000, milliard: 1_000_000_000,
};
/** Sondan keyin shu so'zlar kelsa, bu pul emas (miqdor, sana va h.k.). */
const NOT_MONEY = /^(ta|dona|kg|kilo|gramm|litr|kishi|kun|kuni|oy|yil|soat|marta|foiz|%|-)/;
const CURRENCY_WORD = /^(so'm|sum|som|dollar|usd|\$)/;
const CASE_SUFFIX = "(?:ga|ni|lik|dan)?";

export interface AmountMatch {
  value: number;
  currency: Currency;
  /** Matndan summani olib tashlash uchun belgilar oralig'i. */
  start: number;
  end: number;
}

interface Token {
  text: string;
  start: number;
  end: number;
}

function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  // Son (1 500 000 | 15.000 | 1,5), so'z yoki dollar belgisi.
  const pattern = /\d{1,3}(?:[ .,]\d{3})+(?!\d)|\d+(?:[.,]\d+)?|[a-z']+|\$|%|-/g;
  for (const m of text.matchAll(pattern)) {
    tokens.push({ text: m[0], start: m.index, end: m.index + m[0].length });
  }
  return tokens;
}

function digitValue(token: string): number | undefined {
  if (!/^\d/.test(token)) return undefined;
  if (/^\d{1,3}(?:[ .,]\d{3})+$/.test(token)) return Number(token.replace(/[ .,]/g, ""));
  return Number(token.replace(",", "."));
}

function scaleOf(token: string): number | undefined {
  const m = new RegExp(`^(ming|mln|million|milyon|mlrd|milliard|k)${CASE_SUFFIX}$`).exec(token);
  return m ? SCALES[m[1]!] : undefined;
}

function unitOf(token: string): number | undefined {
  return UNITS[token] ?? UNITS[token.replace(/(ta|ga)$/, "")];
}

/** `from` indeksidan boshlanadigan sonni o'qiydi ("bir yarim million", "o'n besh ming", "15k"). */
function readNumber(tokens: Token[], from: number): { value: number; next: number; scaled: boolean } | undefined {
  let total = 0;
  let group = 0;
  let scaled = false;
  let seen = false;
  let i = from;
  for (; i < tokens.length; i++) {
    const word = tokens[i]!.text;
    const digits = digitValue(word);
    const unit = digits === undefined ? unitOf(word) : undefined;
    const scale = scaleOf(word);
    if (digits !== undefined) {
      // Ikki alohida son yonma-yon kelsa ("2 15000") birlashtirmaymiz.
      if (seen && group !== 0) break;
      group += digits;
    } else if (unit !== undefined) {
      group += unit;
    } else if (word === "yuz") {
      group = (group || 1) * 100;
    } else if (word === "yarim") {
      const next = scaleOf(tokens[i + 1]?.text ?? "");
      if (seen && group === 0 && total > 0) total += total >= 1_000_000 ? 500_000 : 500;
      else if (seen || next) group += 0.5;
      else break;
    } else if (scale !== undefined && (seen || scale >= 1_000)) {
      // "mingga" yakka o'zi kelsa ham 1000 deb olinadi.
      total += (group || 1) * scale;
      group = 0;
      scaled = true;
    } else {
      break;
    }
    seen = true;
  }
  if (!seen) return undefined;
  return { value: total + group, next: i, scaled };
}

interface Candidate extends AmountMatch {
  score: number;
}

function findCandidates(text: string): Candidate[] {
  const tokens = tokenize(text);
  const candidates: Candidate[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const number = readNumber(tokens, i);
    if (!number) continue;
    const first = tokens[i]!;
    const lastIndex = number.next - 1;
    const before = tokens[i - 1];
    const after = tokens[number.next];
    const afterWord = after?.text ?? "";
    const hasCurrency = CURRENCY_WORD.test(afterWord) || before?.text === "$";
    const isDollar = /^(dollar|usd|\$)/.test(afterWord) || before?.text === "$";
    // O'qilgan sonning ichidagi so'zlarni qayta boshlanish sifatida ko'rmaymiz.
    i = lastIndex;
    if (number.value <= 0) continue;
    if (!hasCurrency && !number.scaled && (NOT_MONEY.test(afterWord) || number.value < 100)) continue;
    candidates.push({
      value: number.value,
      currency: isDollar ? "USD" : "UZS",
      start: before?.text === "$" ? before.start : first.start,
      end: after && CURRENCY_WORD.test(afterWord) ? after.end : tokens[lastIndex]!.end,
      score: (hasCurrency ? 4 : 0) + (number.scaled ? 2 : 0) + (number.value >= 1_000 ? 1 : 0),
    });
  }
  return candidates;
}

/** Matndagi aniq pul summalari (birlik, valyuta yoki kamida 1000), kelish tartibida. */
export function findAmounts(text: string): AmountMatch[] {
  return findCandidates(text).filter((c) => c.score > 0);
}

/** Matndagi eng ehtimoliy pul summasini topadi. */
export function findAmount(text: string): AmountMatch | undefined {
  const candidates = findCandidates(text).sort((a, b) => b.score - a.score || b.value - a.value);
  const best = candidates[0];
  if (!best) return undefined;
  const { score: _score, ...match } = best;
  return match;
}
