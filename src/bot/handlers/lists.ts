import { InlineKeyboard, type Composer, type Context } from "grammy";
import { categoryById } from "../../domain/categories.js";
import { periodKey } from "../../services/ledger.js";
import { today, vanish, type Deps } from "../deps.js";
import {
  categoryKeyboard, debtKeyboard, debtText, goalText, MENU, recurringKeyboard, recurringText, txKeyboard, txText,
} from "../views.js";

const HTML = "HTML" as const;

export function registerLists(bot: Composer<Context>, deps: Deps, awaiting: { debtId?: number }): void {
  const { repos } = deps;

  type Extra = Parameters<Context["reply"]>[1];
  /** Ro'yxatni yuboradi: so'rov xabari darrov, ro'yxatning o'zi o'qib bo'lingach o'chadi. */
  function list(name: string, button: string, empty: string, items: () => { text: string; markup: InlineKeyboard }[]) {
    const open = async (ctx: Context) => {
      vanish(deps, ctx, "brief", ctx.msg?.message_id);
      const rows = items();
      if (!rows.length) {
        const sent = await ctx.reply(empty, { parse_mode: HTML });
        vanish(deps, ctx, "notice", sent.message_id);
      }
      for (const row of rows) {
        const sent = await ctx.reply(row.text, { parse_mode: HTML, reply_markup: row.markup } satisfies Extra);
        vanish(deps, ctx, "view", sent.message_id);
      }
    };
    bot.command(name, open);
    bot.hears(button, open);
  }

  list("qarzlar", MENU.debts, "Ochiq qarz yo'q 🎉", () =>
    repos.debts.open().map((d) => ({ text: debtText(d), markup: debtKeyboard(d) })),
  );
  list("doimiy", MENU.recurring, "Doimiy to'lov yo'q. Masalan: <code>har oy 5-kuni ijara 2 mln</code>", () =>
    repos.recurring.all().map((r) => ({ text: recurringText(r), markup: recurringKeyboard(r, periodKey(today(deps))) })),
  );
  list("jamgarma", MENU.goals, "Maqsad yo'q. Masalan: <code>maqsad noutbuk 10 mln</code>", () =>
    repos.goals.all().map((g) => ({ text: goalText(g), markup: new InlineKeyboard().text("🗑 O'chirish", `gdel:${g.id}`) })),
  );
  list("oxirgi", MENU.latest, "Hali yozuv yo'q.", () =>
    repos.transactions.latest(5).reverse().map((t) => ({ text: txText(t), markup: txKeyboard(t) })),
  );

  // Tugma bosilgan xabar amal bajarilgach o'chadi; kategoriya tanlanayotganda esa kutib turadi.
  bot.on("callback_query:data", async (ctx, next) => {
    const action = ctx.callbackQuery.data.split(":")[0]!;
    const id = ctx.callbackQuery.message?.message_id;
    if (["del", "setcat", "dclose", "ddel", "rpay", "rskip", "rdel", "gdel"].includes(action)) vanish(deps, ctx, "brief", id);
    if (action === "cat" || action === "dpart") vanish(deps, ctx, "view", id);
    await next();
  });

  bot.callbackQuery(/^del:(\d+)$/, async (ctx) => {
    repos.transactions.remove(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("O'chirildi");
    await ctx.editMessageText("🗑 Yozuv o'chirildi");
  });

  bot.callbackQuery(/^cat:(\d+)$/, async (ctx) => {
    const tx = repos.transactions.find(Number(ctx.match[1]));
    await ctx.answerCallbackQuery(tx ? undefined : "Yozuv topilmadi");
    if (tx) await ctx.editMessageReplyMarkup({ reply_markup: categoryKeyboard(tx) });
  });

  bot.callbackQuery(/^setcat:(\d+):(\w+)$/, async (ctx) => {
    const tx = deps.ledger.recategorize(Number(ctx.match[1]), categoryById(ctx.match[2]!).id);
    await ctx.answerCallbackQuery(tx ? "Saqlandi" : "Yozuv topilmadi");
    if (tx) await ctx.editMessageText(txText(tx), { parse_mode: HTML, reply_markup: txKeyboard(tx) });
  });

  bot.callbackQuery(/^dclose:(\d+)$/, async (ctx) => {
    repos.debts.close(Number(ctx.match[1]), today(deps));
    await ctx.answerCallbackQuery("Qarz yopildi ✅");
    await ctx.editMessageReplyMarkup();
  });

  bot.callbackQuery(/^dpart:(\d+)$/, async (ctx) => {
    awaiting.debtId = Number(ctx.match[1]);
    await ctx.answerCallbackQuery();
    const prompt = await ctx.reply("Qancha to'landi? (masalan: 200 ming)", { reply_markup: { force_reply: true } });
    vanish(deps, ctx, "view", prompt.message_id);
  });

  bot.callbackQuery(/^ddel:(\d+)$/, async (ctx) => {
    repos.debts.remove(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("O'chirildi");
    await ctx.editMessageText("🗑 Qarz o'chirildi");
  });

  bot.callbackQuery(/^rpay:(\d+)$/, async (ctx) => {
    const tx = deps.ledger.payRecurring(Number(ctx.match[1]), today(deps));
    await ctx.answerCallbackQuery(tx ? "Yozildi" : "Bu oy uchun allaqachon yozilgan");
    await ctx.editMessageReplyMarkup();
    if (tx) {
      const sent = await ctx.reply(txText(tx), { parse_mode: HTML, reply_markup: txKeyboard(tx) });
      vanish(deps, ctx, "brief", sent.message_id);
    }
  });

  bot.callbackQuery(/^rskip:(\d+)$/, async (ctx) => {
    repos.recurring.markDone(Number(ctx.match[1]), periodKey(today(deps)));
    await ctx.answerCallbackQuery("Bu oy o'tkazib yuborildi");
    await ctx.editMessageReplyMarkup();
  });

  bot.callbackQuery(/^rdel:(\d+)$/, async (ctx) => {
    repos.recurring.remove(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("O'chirildi");
    await ctx.editMessageText("🗑 Doimiy to'lov o'chirildi");
  });

  bot.callbackQuery(/^gdel:(\d+)$/, async (ctx) => {
    repos.goals.remove(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("O'chirildi");
    await ctx.editMessageText("🗑 Maqsad o'chirildi");
  });
}
