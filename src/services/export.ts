import writeXlsxFile from "write-excel-file/node";
import { categoryById } from "../domain/categories.js";
import { fromMinor } from "../domain/money.js";
import type { Debt } from "../repositories/debts.js";
import type { Transaction } from "../repositories/transactions.js";

const header = (...titles: string[]) => titles.map((value) => ({ value, fontWeight: "bold" as const }));

export function buildWorkbook(transactions: Transaction[], debts: Debt[]): Promise<Buffer> {
  return writeXlsxFile([
    {
      sheet: "Amallar",
      columns: [{ width: 12 }, { width: 9 }, { width: 14 }, { width: 8 }, { width: 20 }, { width: 40 }],
      data: [
        header("Sana", "Turi", "Summa", "Valyuta", "Kategoriya", "Izoh"),
        ...transactions.map((t) => [
          t.date,
          t.type === "expense" ? "Chiqim" : "Kirim",
          fromMinor(t.amount, t.currency),
          t.currency,
          categoryById(t.category).name,
          t.note,
        ]),
      ],
    },
    {
      sheet: "Qarzlar",
      columns: [{ width: 14 }, { width: 20 }, { width: 14 }, { width: 14 }, { width: 8 }, { width: 12 }, { width: 12 }],
      data: [
        header("Turi", "Kim", "Summa", "To'langan", "Valyuta", "Muddat", "Yopilgan"),
        ...debts.map((d) => [
          d.direction === "owe" ? "Men qarzdorman" : "Menga qarzdor",
          d.person,
          fromMinor(d.amount, d.currency),
          fromMinor(d.paid, d.currency),
          d.currency,
          d.due ?? "",
          d.closed ?? "",
        ]),
      ],
    },
  ]).toBuffer();
}
