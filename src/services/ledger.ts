import { parts, type IsoDate } from "../domain/date.js";
import type { Repositories } from "../repositories/index.js";
import type { Debt } from "../repositories/debts.js";
import type { Budget, Goal, Recurring } from "../repositories/planning.js";
import type { Transaction, TxSource } from "../repositories/transactions.js";
import { words } from "../parser/category.js";
import type { Intent } from "../parser/parse.js";
import { toMinor, fromMinor, toUzs, type Currency } from "../domain/money.js";

export type Outcome =
  | { kind: "tx"; record: Transaction }
  | { kind: "debt"; record: Debt }
  | { kind: "budget"; record: Budget }
  | { kind: "recurring"; record: Recurring }
  | { kind: "goal"; record: Goal; added: number }
  | { kind: "problem"; message: string };

export const periodKey = (date: IsoDate): string => date.slice(0, 7);

/** Parser natijasini bazaga yozadi. Telegram haqida hech narsa bilmaydi. */
export class Ledger {
  constructor(
    private readonly repos: Repositories,
    private readonly usdRate: () => number | null,
  ) {}

  apply(intent: Intent, source: TxSource, today: IsoDate): Outcome {
    switch (intent.kind) {
      case "tx": {
        const { type, amount, currency, category, note, date } = intent;
        return { kind: "tx", record: this.repos.transactions.add({ type, amount, currency, category, note, date, source }) };
      }
      case "debt": {
        const { direction, person, amount, currency, due } = intent;
        return { kind: "debt", record: this.repos.debts.add({ direction, person, amount, currency, due, created: today }) };
      }
      case "repay":
        return { kind: "problem", message: "Qarz qaytarilganini /qarzlar ro'yxatidan belgilang: «✅ Yopildi» yoki «➗ Qisman»." };
      case "budget": {
        const rate = this.usdRate();
        if (intent.currency === "USD" && !rate) return { kind: "problem", message: "Dollar kursi hali olinmagan. Limitni so'mda yozing." };
        const record = { category: intent.category, amount: toUzs(intent.amount, intent.currency, rate ?? 0) };
        this.repos.budgets.set(record.category, record.amount);
        return { kind: "budget", record };
      }
      case "recurring": {
        const { type, amount, currency, category, title, day } = intent;
        const record = this.repos.recurring.add({ type, amount, currency, category, title, day });
        // Shu oydagi sanasi o'tib ketgan bo'lsa, keyingi oydan boshlaymiz.
        if (day < parts(today).day) this.repos.recurring.markDone(record.id, periodKey(today));
        return { kind: "recurring", record };
      }
      case "goal_new":
        return { kind: "goal", record: this.repos.goals.add(intent.name, intent.amount, intent.currency), added: 0 };
      case "goal_add":
        return this.deposit(intent.name, intent.amount, intent.currency);
    }
  }

  private deposit(name: string, amount: number, currency: Currency): Outcome {
    const goals = this.repos.goals.all();
    const query = name.toLowerCase();
    const goal =
      goals.find((g) => query && (g.name.toLowerCase().startsWith(query) || query.startsWith(g.name.toLowerCase()))) ??
      (goals.length === 1 ? goals[0] : undefined);
    if (!goal) {
      const list = goals.map((g) => g.name).join(", ");
      return { kind: "problem", message: list ? `Qaysi maqsad? Mavjudlari: ${list}` : "Avval maqsad yarating: maqsad noutbuk 10 mln" };
    }
    let added = amount;
    if (currency !== goal.currency) {
      const rate = this.usdRate();
      if (!rate) return { kind: "problem", message: "Dollar kursi hali olinmagan. Maqsad valyutasida yozing." };
      added = goal.currency === "UZS" ? toUzs(amount, "USD", rate) : toMinor(fromMinor(amount, "UZS") / rate, "USD");
    }
    this.repos.goals.deposit(goal.id, added);
    return { kind: "goal", record: this.repos.goals.find(goal.id)!, added };
  }

  /** Foydalanuvchi kategoriyani tuzatsa, izohdagi birinchi so'zni eslab qolamiz. */
  recategorize(id: number, category: string): Transaction | undefined {
    const tx = this.repos.transactions.find(id);
    if (!tx) return undefined;
    this.repos.transactions.setCategory(id, category);
    const word = words(tx.note.toLowerCase())[0];
    if (word && word.length > 2) this.repos.keywords.learn(word, category);
    return { ...tx, category };
  }

  /** Doimiy to'lovni shu oy uchun yozadi. Ikki marta yozilmaydi. */
  payRecurring(id: number, today: IsoDate): Transaction | undefined {
    const item = this.repos.recurring.find(id);
    if (!item || item.done_period === periodKey(today)) return undefined;
    this.repos.recurring.markDone(id, periodKey(today));
    const { type, amount, currency, category, title } = item;
    return this.repos.transactions.add({ type, amount, currency, category, note: title, date: today, source: "recurring" });
  }
}
