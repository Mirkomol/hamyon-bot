import type { Db } from "../db/database.js";
import type { TxType } from "../domain/categories.js";
import type { IsoDate } from "../domain/date.js";
import type { Currency } from "../domain/money.js";

export type TxSource = "text" | "voice" | "receipt" | "recurring";

export interface Transaction {
  id: number;
  type: TxType;
  amount: number;
  currency: Currency;
  category: string;
  note: string;
  date: IsoDate;
  source: TxSource;
}

export interface Total {
  type: TxType;
  currency: Currency;
  category: string;
  date: IsoDate;
  amount: number;
}

const COLUMNS = "id, type, amount, currency, category, note, date, source";

export class TransactionRepository {
  constructor(private readonly db: Db) {}

  add(tx: Omit<Transaction, "id">): Transaction {
    const result = this.db
      .prepare(
        `INSERT INTO transactions (type, amount, currency, category, note, date, source)
         VALUES (@type, @amount, @currency, @category, @note, @date, @source)`,
      )
      .run(tx);
    return { ...tx, id: Number(result.lastInsertRowid) };
  }

  find(id: number): Transaction | undefined {
    return this.db.prepare(`SELECT ${COLUMNS} FROM transactions WHERE id = ?`).get(id) as Transaction | undefined;
  }

  setCategory(id: number, category: string): void {
    this.db.prepare("UPDATE transactions SET category = ? WHERE id = ?").run(category, id);
  }

  remove(id: number): boolean {
    return this.db.prepare("DELETE FROM transactions WHERE id = ?").run(id).changes > 0;
  }

  /** Davrdagi summalar: kun, tur, valyuta va kategoriya bo'yicha jamlangan. */
  totals(from: IsoDate, to: IsoDate): Total[] {
    return this.db
      .prepare(
        `SELECT type, currency, category, date, SUM(amount) AS amount FROM transactions
         WHERE date BETWEEN ? AND ? GROUP BY type, currency, category, date`,
      )
      .all(from, to) as Total[];
  }

  list(from: IsoDate, to: IsoDate): Transaction[] {
    return this.db
      .prepare(`SELECT ${COLUMNS} FROM transactions WHERE date BETWEEN ? AND ? ORDER BY date, id`)
      .all(from, to) as Transaction[];
  }

  latest(limit: number): Transaction[] {
    return this.db.prepare(`SELECT ${COLUMNS} FROM transactions ORDER BY id DESC LIMIT ?`).all(limit) as Transaction[];
  }
}
