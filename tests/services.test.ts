import { describe, expect, it } from "vitest";
import { periodOf } from "../src/domain/date.js";
import { formatMoney } from "../src/domain/money.js";
import { findReceiptTotal } from "../src/services/receipt-text.js";
import { taxReceiptUrl } from "../src/services/receipt.js";
import { debtsToRemind } from "../src/services/reminders.js";
import { buildReport } from "../src/services/reports.js";

describe("hisob", () => {
  it("pulni formatlaydi", () => {
    expect(formatMoney(1_500_000, "UZS")).toBe("1 500 000 so'm");
    expect(formatMoney(1250, "USD")).toBe("$12.50");
  });

  it("davrlar yil chegarasidan to'g'ri o'tadi", () => {
    expect(periodOf("month", "2027-01-10", -1)).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(periodOf("day", "2027-01-01", -1).from).toBe("2026-12-31");
  });

  it("kurs bo'lmasa dollarni qo'shib yubormaydi", () => {
    const report = buildReport(
      periodOf("month", "2026-12-31"),
      [{ type: "expense", currency: "USD", category: "food", date: "2026-12-01", amount: 500 }],
      null,
    );
    expect(report).toMatchObject({ expense: 0, usdSkipped: true });
  });

  it("qarz eslatma kunlari", () => {
    const debt = { id: 1, direction: "owe" as const, person: "A", amount: 1, paid: 0, currency: "UZS" as const, created: "2026-12-01", closed: null };
    const days = (due: string) => debtsToRemind([{ ...debt, due }], "2026-12-31").map((d) => d.daysLeft);
    expect(days("2027-01-03")).toEqual([3]);
    expect(days("2027-01-02")).toEqual([]);
    expect(days("2026-12-24")).toEqual([-7]);
  });
});

describe("chek", () => {
  it("umumiy summani topadi, QQSni emas", () => {
    expect(findReceiptTotal("Non 1 x 4 000\nQQS 12% 4 821,43\nJAMI TO'LOV: 45 000,00")).toBe(45_000);
    expect(findReceiptTotal("ИТОГО\n128500.00")).toBe(128_500);
    expect(findReceiptTotal("salom")).toBeUndefined();
  });

  it("faqat soliq saytini ochadi", () => {
    expect(taxReceiptUrl("http://ofd.soliq.uz/check?t=1")?.protocol).toBe("https:");
    expect(taxReceiptUrl("https://ofd.soliq.uz.evil.example/check")).toBeUndefined();
    expect(taxReceiptUrl("https://ofd.soliq.uz@evil.example/")).toBeUndefined();
    expect(taxReceiptUrl("salom")).toBeUndefined();
  });
});
