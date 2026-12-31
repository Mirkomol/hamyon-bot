import type { Db } from "../db/database.js";
import type { IsoDate } from "../domain/date.js";
import type { Currency } from "../domain/money.js";

export interface Debt {
  id: number;
  direction: "owe" | "lent";
  person: string;
  amount: number;
  paid: number;
  currency: Currency;
  due: IsoDate | null;
  created: IsoDate;
  closed: IsoDate | null;
}

export class DebtRepository {
  constructor(private readonly db: Db) {}

  add(debt: Omit<Debt, "id" | "paid" | "closed">): Debt {
    const result = this.db
      .prepare(
        `INSERT INTO debts (direction, person, amount, currency, due, created)
         VALUES (@direction, @person, @amount, @currency, @due, @created)`,
      )
      .run(debt);
    return { ...debt, id: Number(result.lastInsertRowid), paid: 0, closed: null };
  }

  find(id: number): Debt | undefined {
    return this.db.prepare("SELECT * FROM debts WHERE id = ?").get(id) as Debt | undefined;
  }

  open(): Debt[] {
    return this.db.prepare("SELECT * FROM debts WHERE closed IS NULL ORDER BY due IS NULL, due, id").all() as Debt[];
  }

  all(): Debt[] {
    return this.db.prepare("SELECT * FROM debts ORDER BY id").all() as Debt[];
  }

  close(id: number, date: IsoDate): void {
    this.db.prepare("UPDATE debts SET paid = amount, closed = ? WHERE id = ?").run(date, id);
  }

  /** Qisman to'lov. To'liq yopilsa `closed` ham qo'yiladi. */
  pay(id: number, amount: number, date: IsoDate): void {
    this.db
      .prepare(
        `UPDATE debts SET paid = MIN(amount, paid + @amount),
         closed = CASE WHEN paid + @amount >= amount THEN @date ELSE NULL END WHERE id = @id`,
      )
      .run({ id, amount, date });
  }

  remove(id: number): void {
    this.db.prepare("DELETE FROM debts WHERE id = ?").run(id);
  }
}
