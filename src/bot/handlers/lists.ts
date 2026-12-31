import { InlineKeyboard, type Composer, type Context } from "grammy";
import { categoryById } from "../../domain/categories.js";
import { periodKey } from "../../services/ledger.js";
import { today, type Deps } from "../deps.js";
import {
  categoryKeyboard, debtKeyboard, debtText, goalText, MENU, recurringKeyboard, recurringText, txKeyboard, txText,
} from "../views.js";

const HTML = "HTML" as const;

export function registerLists(bot: Composer<Context>, deps: Deps, awaiting: { debtId?: number }): void {
  const { repos } = deps;

  const debts = async (ctx: Context) => {
    const open = repos.debts.open();
    if (!open.length) await ctx.reply("Ochiq qarz yo'q 🎉");
    for (const debt of open) await ctx.reply(debtText(debt), { parse_mode: HTML, reply_markup: debtKeyboard(debt) });
  };
  bot.command("qarzlar", debts);
  bot.hears(MENU.debts, debts);

  const recurring = async (ctx: Context) => {
    const items = repos.recurring.all();
    if (!items.length) await ctx.reply("Doimiy to'lov yo'q. Masalan: <code>har oy 5-kuni ijara 2 mln</code>", { parse_mode: HTML });
    for (const item of items) {
      await ctx.reply(recurringText(item), { parse_mode: HTML, reply_markup: recurringKeyboard(item, periodKey(today(deps))) });
    }
  };
  bot.command("doimiy", recurring);
  bot.hears(MENU.recurring, recurring);

  const goals = async (ctx: Context) => {
    const items = repos.goals.all();
    if (!items.length) await ctx.reply("Maqsad yo'q. Masalan: <code>maqsad noutbuk 10 mln</code>", { parse_mode: HTML });
    for (const goal of items) {
      await ctx.reply(goalText(goal), { parse_mode: HTML, reply_markup: new InlineKeyboard().text("🗑 O'chirish", `gdel:${goal.id}`) });
    }
  };
  bot.command("jamgarma", goals);
  bot.hears(MENU.goals, goals);

  const latest = async (ctx: Context) => {
    const items = repos.transactions.latest(5);
    if (!items.length) await ctx.reply("Hali yozuv yo'q.");
    for (const tx of items.reverse()) await ctx.reply(txText(tx), { parse_mode: HTML, reply_markup: txKeyboard(tx) });
  };
  bot.command("oxirgi", latest);
  bot.hears(MENU.latest, latest);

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
    await ctx.reply("Qancha to'landi? (masalan: 200 ming)", { reply_markup: { force_reply: true } });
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
    if (tx) await ctx.reply(txText(tx), { parse_mode: HTML, reply_markup: txKeyboard(tx) });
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
