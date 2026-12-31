import { categoriesOf, type TxType } from "../domain/categories.js";

const SHORT_SUFFIXES = "(?:ga|ka|ni|ning|dan|da|lar|i|im|imga)*";

export function words(text: string): string[] {
  return text.match(/[a-z']{2,}/g) ?? [];
}

function matches(word: string, keyword: string): boolean {
  // Qisqa o'zaklar ("uy", "gaz") boshqa so'zlarga yopishib ketmasligi kerak.
  if (keyword.length <= 3) return new RegExp(`^${keyword}${SHORT_SUFFIXES}$`).test(word);
  return word.startsWith(keyword);
}

/** `learned` — foydalanuvchi o'zi tuzatgan so'z -> kategoriya juftliklari. */
export function detectCategory(text: string, type: TxType, learned: ReadonlyMap<string, string> = new Map()): string {
  const list = words(text);
  const allowed = new Set(categoriesOf(type).map((c) => c.id));
  for (const word of list) {
    const id = learned.get(word);
    if (id && allowed.has(id)) return id;
  }
  let best: { id: string; length: number } | undefined;
  for (const category of categoriesOf(type)) {
    for (const keyword of category.keywords) {
      if (keyword.length <= (best?.length ?? 0)) continue;
      const found = keyword.includes(" ") ? text.includes(keyword) : list.some((w) => matches(w, keyword));
      if (found) best = { id: category.id, length: keyword.length };
    }
  }
  return best?.id ?? (type === "income" ? "other_in" : "other");
}
