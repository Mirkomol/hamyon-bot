import type { TxType } from "../domain/categories.js";
import { parts, type IsoDate } from "../domain/date.js";
import { toMinor, type Currency } from "../domain/money.js";
import { findAmount, findAmounts, type AmountMatch } from "./amount.js";
import { detectCategory } from "./category.js";
import { normalize } from "./normalize.js";
import { findDate } from "./when.js";

interface Money {
  amount: number;
  currency: Currency;
}

export type Intent =
  | ({ kind: "tx"; type: TxType; category: string; note: string; date: IsoDate } & Money)
  | ({ kind: "debt"; direction: "owe" | "lent"; person: string; due: IsoDate | null } & Money)
  | ({ kind: "repay" } & Money)
  | ({ kind: "budget"; category: string } & Money)
  | ({ kind: "recurring"; type: TxType; category: string; title: string; day: number } & Money)
  | ({ kind: "goal_new"; name: string } & Money)
  | ({ kind: "goal_add"; name: string } & Money);

export interface ParseContext {
  today: IsoDate;
  learned?: ReadonlyMap<string, string>;
}

const EXPENSE_VERBS = /\b(ketdi|ketti|sarf\w*|to'ladim|tuladim|xarj\w*|berdim|sotib oldim|chiqim|ishlatdim)/;
const INCOME_WORDS = /\b(maosh|oylik|avans|daromad|kirim|tushdi|keldi|sotdim|ishlab topdim|mukofot|bonus|stipendiya)/;
const FILLERS = /\b(men|menga|bugun|uchun|so'm|sum|ketdi|ketti|bo'ldi|sarfladim|sarf qildim|to'ladim|xarajat|chiqim|kirim|qildim|berdim|oldim)\b/g;

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function without(text: string, match: AmountMatch): string {
  // Summaga yopishgan kelishik qo'shimchasi ("mingga") ham so'z bilan birga kesiladi.
  return `${text.slice(0, match.start)} ${text.slice(match.end)}`.replace(/\s+/g, " ").trim();
}

function cleanNote(text: string): string {
  const note = text.replace(FILLERS, " ").replace(/[+.,!?:;]+/g, " ").replace(/\s+/g, " ").replace(/^-+|-+$/g, "").trim();
  return capitalize(note);
}

function detectType(text: string): TxType {
  if (text.startsWith("+")) return "income";
  if (EXPENSE_VERBS.test(text)) return "expense";
  return INCOME_WORDS.test(text) ? "income" : "expense";
}

function parseDebt(text: string, money: Money, rest: string, due: IsoDate | null): Intent {
  const candidates = [...rest.matchAll(/\b([a-z']{2,}?)(dan|ga|ka|qa)\b/g)].filter(
    (m) => !/^(qarz|men|ming|so'm|dollar)/.test(m[0]) && !m[0].endsWith("gacha"),
  );
  const person = candidates[0];
  let direction: "owe" | "lent";
  if (/\bmendan\b/.test(text)) direction = "lent";
  else if (/\bmenga\b.*\bber(di|gan|ib)\b/.test(text)) direction = "owe";
  else if (/\bber(dim|ib turdim)\b/.test(text)) direction = "lent";
  else if (/\bol(dim|ib|gan|ganman)\b|qarzman|qarzdorman/.test(text)) direction = "owe";
  else if (/\bmenga\b/.test(text)) direction = "lent";
  else direction = person?.[2] === "dan" ? "owe" : "lent";
  // "menga Ali 100 ming qarz" — qo'shimchasiz ism.
  const bare = rest.replace(/\b(qarz\w*|men\w*|oldim|berdim|turdim|edi)\b|[+.,!?:;-]/g, " ").trim().split(/\s+/)[0];
  const name = person?.[1] ?? (bare || "noma'lum");
  return { kind: "debt", direction, person: capitalize(name), due, ...money };
}

function parseOne(segment: string, context: ParseContext, fallbackDate: IsoDate): Intent | undefined {
  const isDebt = /\bqarz/.test(segment);
  const found = findDate(segment, context.today, isDebt ? "future" : "past");
  const text = found?.rest ?? segment;

  const recurring = /\bhar oy(ning)?\b/.test(text);
  const dayMatch = recurring ? /\b(\d{1,2})\s*-?\s*(kuni|kunida|sanada|sanasida|chi kuni)\b/.exec(text) : null;
  const body = dayMatch ? text.replace(dayMatch[0], " ") : text;

  const match = findAmount(body);
  if (!match) return undefined;
  const money: Money = { amount: toMinor(match.value, match.currency), currency: match.currency };
  const rest = without(body, match).replace(/^(ga|ni|lik)\b/, "").trim();

  if (isDebt && /\b(qaytar|uzdim|to'ladi)/.test(text)) return { kind: "repay", ...money };
  if (isDebt) return parseDebt(text, money, rest, found?.date ?? null);

  if (/\b(limit|byudjet)/.test(text)) {
    return { kind: "budget", category: detectCategory(rest, "expense", context.learned), ...money };
  }

  if (recurring) {
    const type = detectType(body);
    const title = cleanNote(rest.replace(/\bhar oy(ning)?\b/g, " "));
    const day = dayMatch ? Number(dayMatch[1]) : parts(context.today).day;
    const category = detectCategory(rest, type, context.learned);
    return { kind: "recurring", type, category, title: title || "To'lov", day: Math.min(Math.max(day, 1), 31), ...money };
  }

  const goalName = () => cleanNote(rest.replace(/\b(maqsad\w*|jamg'ar\w*|qo'sh\w*|yig'\w*)\b/g, " ")).replace(/(ga|uchun)$/, "").trim();
  if (/\bmaqsad/.test(text)) return { kind: "goal_new", name: goalName() || "Jamg'arma", ...money };
  if (/\bjamg'ar/.test(text)) return { kind: "goal_add", name: goalName(), ...money };

  const type = detectType(body);
  return {
    kind: "tx",
    type,
    category: detectCategory(rest || body, type, context.learned),
    note: cleanNote(rest),
    date: found?.date ?? fallbackDate,
    ...money,
  };
}

/** "nonga 6 ming taksiga 20 ming" kabi vergulsiz aytilgan bir nechta summani ajratadi. */
function splitByAmounts(segment: string): string[] {
  const amounts = findAmounts(segment);
  if (amounts.length < 2 || /\bqarz|\bhar oy|\b(limit|byudjet|maqsad|jamg'ar)/.test(segment)) return [segment];
  // Summa gap boshida bo'lsa ("6 ming nonga"), bo'lak summadan boshlanadi, aks holda summa bilan tugaydi.
  const amountFirst = amounts[0]!.start === 0;
  const cuts = amountFirst ? amounts.slice(1).map((a) => a.start) : amounts.slice(0, -1).map((a) => a.end);
  return [0, ...cuts].map((from, i) => segment.slice(from, cuts[i] ?? segment.length).trim());
}

/** Matn yoki ovozdan olingan gapni bir yoki bir nechta amalga aylantiradi. */
export function parseMessage(input: string, context: ParseContext): Intent[] {
  const text = normalize(input);
  const segments = text.split(/\n+|;|,\s+|\s+va\s+|\s+keyin\s+/).map((s) => s.trim()).filter(Boolean);
  // Faqat har bir bo'lakda summa bo'lsagina alohida amallar deb hisoblaymiz.
  const separable = segments.length > 1 && segments.every((s) => findAmount(s) && !/\bqarz|\bhar oy/.test(s));
  const fallbackDate = findDate(text, context.today, "past")?.date ?? context.today;
  return (separable ? segments : [text])
    .flatMap(splitByAmounts)
    .map((s) => parseOne(s, context, fallbackDate))
    .filter((intent): intent is Intent => intent !== undefined);
}
