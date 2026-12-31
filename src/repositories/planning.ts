import type { Db } from "../db/database.js";
import type { TxType } from "../domain/categories.js";
import type { Currency } from "../domain/money.js";

export interface Budget {
  category: string;
  /** Oylik limit, so'mda. */
  amount: number;
}

export interface Recurring {
  id: number;
  type: TxType;
  amount: number;
  currency: Currency;
  category: string;
  title: string;
  day: number;
  /** Oxirgi yozilgan yoki o'tkazib yuborilgan oy: "YYYY-MM". */
  done_period: string | null;
}

export interface Goal {
  id: number;
  name: string;
  target: number;
  saved: number;
  currency: Currency;
}

export class BudgetRepository {
  constructor(private readonly db: Db) {}

  set(category: string, amount: number): void {
    this.db
      .prepare("INSERT INTO budgets (category, amount) VALUES (?, ?) ON CONFLICT (category) DO UPDATE SET amount = excluded.amount")
      .run(category, amount);
  }

  all(): Budget[] {
    return this.db.prepare("SELECT * FROM budgets ORDER BY category").all() as Budget[];
  }

  remove(category: string): void {
    this.db.prepare("DELETE FROM budgets WHERE category = ?").run(category);
  }
}

export class RecurringRepository {
  constructor(private readonly db: Db) {}

  add(item: Omit<Recurring, "id" | "done_period">): Recurring {
    const result = this.db
      .prepare(
        `INSERT INTO recurring (type, amount, currency, category, title, day)
         VALUES (@type, @amount, @currency, @category, @title, @day)`,
      )
      .run(item);
    return { ...item, id: Number(result.lastInsertRowid), done_period: null };
  }

  find(id: number): Recurring | undefined {
    return this.db.prepare("SELECT * FROM recurring WHERE id = ?").get(id) as Recurring | undefined;
  }

  all(): Recurring[] {
    return this.db.prepare("SELECT * FROM recurring ORDER BY day, id").all() as Recurring[];
  }

  markDone(id: number, period: string): void {
    this.db.prepare("UPDATE recurring SET done_period = ? WHERE id = ?").run(period, id);
  }

  remove(id: number): void {
    this.db.prepare("DELETE FROM recurring WHERE id = ?").run(id);
  }
}

export class GoalRepository {
  constructor(private readonly db: Db) {}

  add(name: string, target: number, currency: Currency): Goal {
    const result = this.db.prepare("INSERT INTO goals (name, target, currency) VALUES (?, ?, ?)").run(name, target, currency);
    return { id: Number(result.lastInsertRowid), name, target, currency, saved: 0 };
  }

  find(id: number): Goal | undefined {
    return this.db.prepare("SELECT * FROM goals WHERE id = ?").get(id) as Goal | undefined;
  }

  all(): Goal[] {
    return this.db.prepare("SELECT * FROM goals ORDER BY id").all() as Goal[];
  }

  deposit(id: number, amount: number): void {
    this.db.prepare("UPDATE goals SET saved = saved + ? WHERE id = ?").run(amount, id);
  }

  remove(id: number): void {
    this.db.prepare("DELETE FROM goals WHERE id = ?").run(id);
  }
}
