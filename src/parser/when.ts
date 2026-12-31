import { addDays, makeDate, MONTHS, parts, type IsoDate } from "../domain/date.js";

/** `past` — bo'lib o'tgan voqea (chiqim), `future` — muddat (qarz). */
export type Direction = "past" | "future";

export interface DateMatch {
  date: IsoDate;
  /** Sana iboralari olib tashlangan matn. */
  rest: string;
}

const RELATIVE: Array<[RegExp, number]> = [
  [/\b(o'tgan kuni|avvalgi kuni)\b/, -2],
  [/\bbugun(gacha)?\b/, 0],
  [/\bkecha\b/, -1],
  [/\bertaga(cha)?\b/, 1],
  [/\bindinga(cha)?\b/, 2],
  [/\b(bir )?haftadan (keyin|so'ng)\b/, 7],
  [/\b(bir )?oydan (keyin|so'ng)\b/, 30],
];

export function findDate(text: string, today: IsoDate, direction: Direction): DateMatch | undefined {
  const cut = (match: RegExpExecArray) => (text.slice(0, match.index) + " " + text.slice(match.index + match[0].length)).replace(/\s+/g, " ").trim();

  const offset = /\b(\d{1,3}) kun(dan)? (oldin|avval|keyin|so'ng)(gacha)?\b/.exec(text);
  if (offset) {
    const sign = offset[3] === "oldin" || offset[3] === "avval" ? -1 : 1;
    return { date: addDays(today, sign * Number(offset[1])), rest: cut(offset) };
  }

  for (const [pattern, days] of RELATIVE) {
    const match = pattern.exec(text);
    if (match) return { date: addDays(today, days), rest: cut(match) };
  }

  const calendar = new RegExp(`\\b(\\d{1,2})\\s*-?\\s*(?:chi )?(${MONTHS.join("|")}|sentyabr|oktyabr)(ga|da|gacha|ning)?\\b`).exec(text);
  if (calendar) {
    const name = calendar[2]!.replace("sentyabr", "sentabr").replace("oktyabr", "oktabr");
    const month = MONTHS.indexOf(name as (typeof MONTHS)[number]) + 1;
    const day = Number(calendar[1]);
    let year = parts(today).year;
    let date = makeDate(year, month, day);
    if (direction === "past" && date > today) date = makeDate(--year, month, day);
    if (direction === "future" && date < today) date = makeDate(++year, month, day);
    return { date, rest: cut(calendar) };
  }
  return undefined;
}
