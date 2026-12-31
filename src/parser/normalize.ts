const CYRILLIC: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k",
  л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "x", ц: "ts",
  ч: "ch", ш: "sh", щ: "sh", ъ: "'", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o'", қ: "q",
  ғ: "g'", ҳ: "h",
};

/**
 * Turli yozuvlarni bitta ko'rinishga keltiradi: kichik harf, bir xil apostrof,
 * "ö" -> "o'", kirill -> lotin.
 */
export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[ʻʼ‘’`´]/g, "'")
    .replace(/ö/g, "o'")
    .replace(/ğ/g, "g'")
    .replace(/[а-яёўқғҳ]/g, (ch) => CYRILLIC[ch] ?? ch)
    .replace(/[\t ]+/g, " ")
    .trim();
}
