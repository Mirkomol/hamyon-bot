import { normalize } from "../parser/normalize.js";

const TOTAL_LINE = /(jami to'lov|to'lov uchun|umumiy|jami|itogo|itog|k oplate|vsego|total)/;
/** QQS va chegirma qatorlari umumiy summa emas. */
const IGNORE = /(qqs|nds|chegirma|skidka|qaytim|sdacha)/;

function amounts(line: string): number[] {
  return [...line.matchAll(/\d{1,3}(?:[ ,.]\d{3})+(?:[.,]\d{2})?(?!\d)|\d+(?:[.,]\d{2})?/g)].map((m) => {
    const raw = m[0].replace(/[.,]\d{2}$/, "").replace(/[ ,.]/g, "");
    return Number(raw);
  });
}

/** Chek matnidan umumiy summani (so'mda) topadi. Topilmasa `undefined`. */
export function findReceiptTotal(text: string): number | undefined {
  const lines = normalize(text).split("\n").map((l) => l.trim()).filter(Boolean);
  const found: number[] = [];
  lines.forEach((line, i) => {
    if (!TOTAL_LINE.test(line) || IGNORE.test(line)) return;
    let values = amounts(line);
    if (values.length === 0) values = amounts(lines[i + 1] ?? "");
    found.push(...values.filter((v) => v >= 100 && v < 1_000_000_000));
  });
  return found.length ? Math.max(...found) : undefined;
}
