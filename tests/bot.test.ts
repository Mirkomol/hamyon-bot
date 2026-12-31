import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Update } from "grammy/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app.js";
import { tick } from "../src/bot/scheduler.js";
import { loadConfig } from "../src/config.js";
import { todayIn } from "../src/domain/date.js";

const OWNER = 42;
let dir: string;
let app: ReturnType<typeof createApp>;
let calls: { method: string; payload: any }[];
let updateId = 0;
let sentId = 100;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "hamyon-"));
  app = createApp(loadConfig({ BOT_TOKEN: "123456:test-token", OWNER_ID: String(OWNER), DATA_DIR: dir }));
  calls = [];
  // Telegram'ga hech narsa yuborilmaydi: barcha so'rovlar shu yerda ushlab qolinadi.
  app.bot.api.config.use(async (_prev, method, payload) => {
    calls.push({ method, payload });
    return { ok: true, result: { message_id: ++sentId, date: 0, chat: { id: OWNER, type: "private" } } } as any;
  });
  app.bot.botInfo = { id: 1, is_bot: true, first_name: "Hamyon", username: "hamyon_test_bot" } as any;
  // Testda tarmoqqa chiqmaslik uchun kursni oldindan yozib qo'yamiz.
  app.deps.repos.rates.save(todayIn("Asia/Tashkent"), 12_000);
});

afterEach(() => {
  app.deps.db.close();
  rmSync(dir, { recursive: true, force: true });
});

const from = (id: number) => ({ id, is_bot: false, first_name: "T" });
const message = (text: string, userId = OWNER): Update => ({
  update_id: ++updateId,
  message: {
    message_id: updateId,
    date: 0,
    chat: { id: userId, type: "private", first_name: "T" },
    from: from(userId),
    text,
    ...(text.startsWith("/") ? { entities: [{ type: "bot_command" as const, offset: 0, length: text.split(" ")[0]!.length }] } : {}),
  },
});
const press = (data: string): Update => ({
  update_id: ++updateId,
  callback_query: {
    id: String(updateId),
    chat_instance: "1",
    from: from(OWNER),
    data,
    message: { message_id: 1, date: 0, chat: { id: OWNER, type: "private", first_name: "T" } },
  },
});
const send = async (update: Update) => {
  calls = [];
  await app.bot.handleUpdate(update);
};
const texts = () => calls.map((c) => c.payload.text).filter(Boolean).join("\n");

describe("bot", () => {
  it("begona odamga javob bermaydi", async () => {
    await send(message("nonga 15 ming", 7));
    expect(calls).toHaveLength(0);
    expect(app.deps.repos.transactions.latest(1)).toHaveLength(0);
  });

  it("chiqimni yozadi, kategoriyani o'zgartiradi va eslab qoladi, o'chiradi", async () => {
    await send(message("malina 15 ming"));
    expect(texts()).toContain("15 000 so'm");
    const tx = app.deps.repos.transactions.latest(1)[0]!;
    expect(tx.category).toBe("other");

    await send(press(`setcat:${tx.id}:food`));
    await send(message("malina 20 ming"));
    expect(app.deps.repos.transactions.latest(1)[0]!.category).toBe("food");

    await send(press(`del:${tx.id}`));
    expect(app.deps.repos.transactions.find(tx.id)).toBeUndefined();
  });

  it("limitdan oshsa ogohlantiradi", async () => {
    await send(message("oziq-ovqat limit 100 ming"));
    await send(message("go'shtga 90 ming"));
    expect(texts()).toContain("90%");
  });

  it("qarzni qisman to'lash va yopish", async () => {
    await send(message("Alidan 500 ming qarz oldim"));
    const debt = app.deps.repos.debts.open()[0]!;
    await send(press(`dpart:${debt.id}`));
    const reply = message("200 ming");
    reply.message!.reply_to_message = { message_id: 1, date: 0, chat: reply.message!.chat } as any;
    await send(reply);
    expect(app.deps.repos.debts.find(debt.id)!.paid).toBe(200_000);
    await send(press(`dclose:${debt.id}`));
    expect(app.deps.repos.debts.open()).toHaveLength(0);
  });

  it("maqsad, jamg'arma va doimiy to'lov", async () => {
    await send(message("maqsad noutbuk 10 mln"));
    await send(message("jamg'armaga noutbuk 500 ming"));
    expect(app.deps.repos.goals.all()[0]).toMatchObject({ saved: 500_000, target: 10_000_000 });

    await send(message("har oy 31-kuni internet 100 ming"));
    const item = app.deps.repos.recurring.all()[0]!;
    await send(press(`rpay:${item.id}`));
    await send(press(`rpay:${item.id}`));
    expect(app.deps.repos.transactions.latest(10)).toHaveLength(1);
  });

  it("hisobot grafigi, byudjet grafigi va Excel yaratiladi", async () => {
    await send(message("nonga 15 ming, taksiga 5$"));
    await send(message("maosh 8 mln tushdi"));
    await send(message("transport limit 500 ming"));

    for (const kind of ["day", "month", "year"]) {
      await send(press(`rep:${kind}:0`));
      expect(calls.map((c) => c.method)).toContain("sendPhoto");
      expect(texts()).toContain("75 000 so'm");
    }
    await send(message("/byudjet"));
    expect(calls.map((c) => c.method)).toContain("sendPhoto");
    await send(message("/eksport"));
    expect(calls.map((c) => c.method)).toContain("sendDocument");
  });

  it("tasdiqlash tugmasi ikki marta bosilsa ham bir marta yozadi", async () => {
    const id = app.deps.repos.pending.put({
      source: "voice",
      intents: [{ kind: "tx", type: "expense", amount: 1000, currency: "UZS", category: "food", note: "Non", date: "2026-12-31" }],
    });
    await send(press(`ok:${id}`));
    await send(press(`ok:${id}`));
    expect(app.deps.repos.transactions.latest(10)).toHaveLength(1);
  });

  it("qarz eslatmasi bir marta yuboriladi", async () => {
    const today = todayIn("Asia/Tashkent");
    app.deps.repos.debts.add({ direction: "owe", person: "Ali", amount: 1000, currency: "UZS", due: today, created: today });
    calls = [];
    // Soatga bog'liq bo'lmasligi uchun vaqt mintaqasini ertalabdan keyingi qilib olamiz.
    const zone = ["Etc/GMT-5", "Etc/GMT+7", "Etc/GMT-12", "Etc/GMT+0"].find((z) => {
      const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: z, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
      return h >= 9 && todayIn(z) === today;
    });
    if (!zone) return;
    app.deps.config.TZ_NAME = zone;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      await tick(app.deps, app.bot.api);
      await tick(app.deps, app.bot.api);
      const reminders = calls.filter((c) => String(c.payload.text).includes("qarz muddati"));
      expect(reminders).toHaveLength(1);
      await vi.advanceTimersByTimeAsync(61_000);
      expect(calls.some((c) => c.method === "deleteMessage")).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("amal xabarlari 5 soniyadan keyin o'chadi, yozuv esa qoladi", async () => {
    vi.useFakeTimers();
    try {
      await send(message("nonga 15 ming"));
      const deleted = () => calls.filter((c) => c.method === "deleteMessage").map((c) => c.payload.message_id);
      await vi.advanceTimersByTimeAsync(4_000);
      expect(deleted()).toHaveLength(0);
      await vi.advanceTimersByTimeAsync(2_000);
      // Foydalanuvchi xabari va botning javobi.
      expect(deleted()).toHaveLength(2);
      expect(app.deps.repos.transactions.latest(5)).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("hisobot va yordam 1 daqiqadan keyin o'chadi", async () => {
    vi.useFakeTimers();
    try {
      const deleted = () => calls.filter((c) => c.method === "deleteMessage").length;
      await send(message("/help"));
      await vi.advanceTimersByTimeAsync(59_000);
      expect(deleted()).toBe(1); // faqat foydalanuvchi buyrug'i
      await vi.advanceTimersByTimeAsync(2_000);
      expect(deleted()).toBe(2);
    } finally {
      vi.useRealTimers();
    }
  });

  it("menyu xabari o'chmaydi, yangisi kelsa eskisi almashadi", async () => {
    vi.useFakeTimers();
    try {
      await send(message("/start"));
      const home = app.deps.repos.settings.get("home_message_id");
      await vi.advanceTimersByTimeAsync(3_600_000);
      const deleted = () => calls.filter((c) => c.method === "deleteMessage").map((c) => String(c.payload.message_id));
      expect(deleted()).not.toContain(home);
      await send(message("/start"));
      expect(deleted()).toContain(home);
      expect(app.deps.repos.settings.get("home_message_id")).not.toBe(home);
    } finally {
      vi.useRealTimers();
    }
  });

  it("o'chir so'zi oxirgi yozuvni o'chiradi", async () => {
    await send(message("nonga 15 ming"));
    await send(message("taksiga 20 ming"));
    await send(message("öchir"));
    expect(app.deps.repos.transactions.latest(5).map((t) => t.amount)).toEqual([15_000]);
  });
});
