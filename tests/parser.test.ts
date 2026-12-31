import { describe, expect, it } from "vitest";
import { findAmount } from "../src/parser/amount.js";
import { normalize } from "../src/parser/normalize.js";
import { parseMessage, type Intent } from "../src/parser/parse.js";

const today = "2026-12-31";
const one = (text: string): Intent => {
  const result = parseMessage(text, { today });
  expect(result).toHaveLength(1);
  return result[0]!;
};

describe("findAmount", () => {
  it.each([
    ["15 ming", 15_000],
    ["15000", 15_000],
    ["15 000 so'm", 15_000],
    ["1.500.000", 1_500_000],
    ["1,5 mln", 1_500_000],
    ["15k", 15_000],
    ["yarim million", 500_000],
    ["bir yarim million", 1_500_000],
    ["o'n besh ming", 15_000],
    ["yuz ming", 100_000],
    ["besh yuz ellik ming", 550_000],
    ["bir million ikki yuz ming", 1_200_000],
    ["mingga", 1_000],
    ["2 ta non 6 ming", 6_000],
  ])("%s", (text, value) => expect(findAmount(text)?.value).toBe(value));

  it("dollarni taniydi", () => {
    expect(findAmount("$100")).toMatchObject({ value: 100, currency: "USD" });
    expect(findAmount("50 dollar")).toMatchObject({ value: 50, currency: "USD" });
  });

  it("sana va miqdorni summa deb olmaydi", () => {
    expect(findAmount("5-yanvar")).toBeUndefined();
    expect(findAmount("2 ta non")).toBeUndefined();
  });
});

describe("normalize", () => {
  it("turli yozuvlarni birlashtiradi", () => {
    expect(normalize("Gösht")).toBe("go'sht");
    expect(normalize("нонга")).toBe("nonga");
  });
});

describe("parseMessage", () => {
  it("ovozdagi oddiy chiqim", () => {
    expect(one("Men bugun nonga 15 ming ketti")).toMatchObject({
      kind: "tx", type: "expense", amount: 15_000, category: "food", date: today, note: "Nonga",
    });
  });

  it("kecha va dollar", () => {
    expect(one("kecha taksiga 5$")).toMatchObject({ category: "transport", amount: 500, currency: "USD", date: "2026-12-30" });
  });

  it("kirim", () => {
    expect(one("maosh 8 mln tushdi")).toMatchObject({ type: "income", category: "salary", amount: 8_000_000 });
  });

  it("bir xabarda bir nechta chiqim", () => {
    const result = parseMessage("nonga 6 ming, taksiga 20 ming", { today });
    expect(result.map((r) => r.amount)).toEqual([6_000, 20_000]);
  });

  it("qarz olish va berish", () => {
    expect(one("Alidan 500 ming qarz oldim 15-yanvargacha")).toMatchObject({
      kind: "debt", direction: "owe", person: "Ali", amount: 500_000, due: "2027-01-15",
    });
    expect(one("Valiga 100$ qarz berdim")).toMatchObject({ kind: "debt", direction: "lent", person: "Vali", due: null });
  });

  it("byudjet, doimiy to'lov va maqsad", () => {
    expect(one("oziq-ovqat limit 2 mln")).toMatchObject({ kind: "budget", category: "food", amount: 2_000_000 });
    expect(one("har oy 5-kuni ijara 2 mln")).toMatchObject({ kind: "recurring", day: 5, category: "home", title: "Ijara" });
    expect(one("maqsad noutbuk 10 mln")).toMatchObject({ kind: "goal_new", name: "Noutbuk" });
    expect(one("jamg'armaga noutbuk 500 ming")).toMatchObject({ kind: "goal_add", name: "Noutbuk" });
  });

  it("summasiz matn", () => {
    expect(parseMessage("salom", { today })).toEqual([]);
  });

  it("vergulli minglik", () => {
    expect(one("nonga 15,000")).toMatchObject({ amount: 15_000 });
    expect(one("ijaraga 1,500,000")).toMatchObject({ amount: 1_500_000 });
  });

  it("vergulsiz aytilgan bir nechta chiqim", () => {
    const amounts = (text: string) => parseMessage(text, { today }).map((r) => r.amount);
    expect(amounts("nonga 6 ming taksiga 20 ming ketdi")).toEqual([6_000, 20_000]);
    expect(amounts("6 ming nonga 20 ming taksiga")).toEqual([6_000, 20_000]);
    expect(amounts("1 million 200 ming ijara")).toEqual([1_200_000]);
  });

  it("qarz yo'nalishi va qaytarish", () => {
    expect(one("Ali menga 100 ming qarz berdi")).toMatchObject({ direction: "owe", person: "Ali" });
    expect(one("Ali mendan 100 ming qarz oldi")).toMatchObject({ direction: "lent", person: "Ali" });
    expect(one("Alidan olgan qarzimni 200 ming qaytardim")).toMatchObject({ kind: "repay" });
  });
});
