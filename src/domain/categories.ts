export type TxType = "expense" | "income";

export interface Category {
  id: string;
  type: TxType;
  emoji: string;
  name: string;
  color: string;
  /** So'z boshlanishi bo'yicha solishtiriladi: "non" -> "nonga", "nonni". */
  keywords: string[];
}

export const CATEGORIES: readonly Category[] = [
  { id: "food", type: "expense", emoji: "🍞", name: "Oziq-ovqat", color: "#f59e0b",
    keywords: ["non", "ovqat", "go'sht", "sut", "bozor", "market", "korzinka", "makro", "meva", "sabzavot", "tushlik", "nonushta", "kafe", "restoran", "osh", "somsa", "choy", "kofe", "qahva", "ichimlik", "shirinlik", "yog'", "guruch", "tuxum", "lavash", "burger", "pitsa", "evos", "oziq"] },
  { id: "transport", type: "expense", emoji: "🚕", name: "Transport", color: "#3b82f6",
    keywords: ["taksi", "taxi", "yandex", "avtobus", "metro", "benzin", "metan", "propan", "zapravka", "yoqilg'i", "mashina", "parkovka", "poyezd", "samolyot", "bilet", "yo'lkira", "transport", "moy"] },
  { id: "utilities", type: "expense", emoji: "💡", name: "Kommunal", color: "#14b8a6",
    keywords: ["svet", "elektr", "gaz", "suv", "kommunal", "issiqlik", "musor", "chiqindi"] },
  { id: "home", type: "expense", emoji: "🏠", name: "Uy-joy", color: "#8b5cf6",
    keywords: ["ijara", "kvartira", "ta'mir", "mebel", "idish", "uy", "xo'jalik"] },
  { id: "telecom", type: "expense", emoji: "📱", name: "Aloqa va internet", color: "#06b6d4",
    keywords: ["internet", "telefon", "paynet", "beeline", "ucell", "uzmobile", "mobiuz", "humans", "wifi", "obuna", "aloqa"] },
  { id: "health", type: "expense", emoji: "💊", name: "Sog'liq", color: "#ef4444",
    keywords: ["dori", "apteka", "doktor", "shifokor", "klinika", "tish", "analiz", "sport", "trenajor", "fitnes"] },
  { id: "clothes", type: "expense", emoji: "👕", name: "Kiyim", color: "#ec4899",
    keywords: ["kiyim", "ko'ylak", "shim", "kurtka", "poyabzal", "krossovka", "tufli", "futbolka"] },
  { id: "education", type: "expense", emoji: "📚", name: "Ta'lim", color: "#6366f1",
    keywords: ["kitob", "kurs", "o'qish", "kontrakt", "maktab", "universitet", "repetitor", "daftar"] },
  { id: "fun", type: "expense", emoji: "🎬", name: "Ko'ngilochar", color: "#f97316",
    keywords: ["kino", "o'yin", "konsert", "park", "sayohat", "dam"] },
  { id: "gifts", type: "expense", emoji: "🎁", name: "Sovg'a va ehson", color: "#d946ef",
    keywords: ["sovg'a", "to'y", "ehson", "sadaqa", "hadya", "gul"] },
  { id: "other", type: "expense", emoji: "📦", name: "Boshqa", color: "#94a3b8", keywords: [] },
  { id: "salary", type: "income", emoji: "💼", name: "Maosh", color: "#22c55e",
    keywords: ["maosh", "oylik", "avans", "ish haqi", "stipendiya", "mukofot", "bonus"] },
  { id: "business", type: "income", emoji: "📈", name: "Biznes va ish", color: "#10b981",
    keywords: ["biznes", "savdo", "sotdim", "sotuv", "frilans", "loyiha", "mijoz", "buyurtma"] },
  { id: "gift_in", type: "income", emoji: "🎉", name: "Sovg'a", color: "#84cc16",
    keywords: ["sovg'a", "hadya", "suyunchi"] },
  { id: "other_in", type: "income", emoji: "💰", name: "Boshqa kirim", color: "#a3e635", keywords: [] },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));

export function categoryById(id: string): Category {
  return BY_ID.get(id) ?? BY_ID.get("other")!;
}

export function categoriesOf(type: TxType): Category[] {
  return CATEGORIES.filter((c) => c.type === type);
}
