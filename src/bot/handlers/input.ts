import { InlineKeyboard, type Composer, type Context } from "grammy";
import { categoryById } from "../../domain/categories.js";
import { formatMoney, toMinor } from "../../domain/money.js";
import { findAmount } from "../../parser/amount.js";
import { detectCategory } from "../../parser/category.js";
import { normalize } from "../../parser/normalize.js";
import { parseMessage, type Intent } from "../../parser/parse.js";
import type { TxSource } from "../../repositories/transactions.js";
import type { Outcome } from "../../services/ledger.js";
import { budgetStatus, budgetWarning } from "../../services/reports.js";
import { today, vanish, type Deps } from "../deps.js";
import { debtKeyboard, debtText, escapeHtml, goalText, intentPreview, recurringText, txKeyboard, txText } from "../views.js";
import { makeReport } from "./reports.js";

const HTML = "HTML" as const;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface Pending {
  intents: Intent[];
  source: TxSource;
  /** Foydalanuvchining ovozli xabari yoki rasmi — tasdiqlangach o'chiriladi. */
  messageId?: number;
}

async function download(ctx: Context, token: string): Promise<Buffer> {
  const file = await ctx.getFile();
  if ((file.file_size ?? 0) > MAX_FILE_BYTES) throw new Error("Fayl juda katta");
  const res = await fetch(`https://api.telegram.org/file/bot${token}/${file.file_path}`, { signal: AbortSignal.timeout(30_000) });
  if (!res.ok) throw new Error(`Faylni yuklab bo'lmadi: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

export function registerInput(bot: Composer<Context>, deps: Deps, awaiting: { debtId?: number }): void {
  const { repos, ledger, config } = deps;
  const context = () => ({ today: today(deps), learned: repos.keywords.all() });

  const say = async (ctx: Context, lifetime: "brief" | "notice", text: string, extra?: Parameters<Context["reply"]>[1]) => {
    const sent = await ctx.reply(text, { parse_mode: HTML, ...extra });
    vanish(deps, ctx, lifetime, sent.message_id);
  };

  async function show(ctx: Context, outcome: Outcome): Promise<void> {
    switch (outcome.kind) {
      case "tx": {
        await say(ctx, "brief", txText(outcome.record), { reply_markup: txKeyboard(outcome.record) });
        if (outcome.record.type !== "expense") return;
        const budgets = repos.budgets.all().filter((b) => b.category === outcome.record.category);
        const [status] = budgetStatus(budgets, makeReport(deps, "month"));
        const warning = status && budgetWarning(status);
        if (warning) await say(ctx, "notice", warning);
        return;
      }
      case "debt":
        await say(ctx, "brief", `✅ Saqlandi\n${debtText(outcome.record)}`, { reply_markup: debtKeyboard(outcome.record) });
        return;
      case "budget": {
        const c = categoryById(outcome.record.category);
        await say(ctx, "brief", `🎯 ${c.emoji} ${c.name}: oyiga ${formatMoney(outcome.record.amount, "UZS")} limit qo'yildi`);
        return;
      }
      case "recurring":
        await say(ctx, "brief", `✅ Saqlandi\n${recurringText(outcome.record)}`);
        return;
      case "goal":
        await say(ctx, "brief", goalText(outcome.record));
        return;
      case "problem":
        await say(ctx, "notice", escapeHtml(outcome.message));
    }
  }

  async function apply(ctx: Context, intents: Intent[], source: TxSource): Promise<void> {
    for (const intent of intents) await show(ctx, ledger.apply(intent, source, today(deps)));
  }

  /** Tasdiq so'rovi: javob berilgach darrov o'chadi. */
  async function confirm(ctx: Context, header: string, intents: Intent[], source: TxSource): Promise<void> {
    const id = repos.pending.put({ intents, source, messageId: ctx.msg?.message_id } satisfies Pending);
    const sent = await ctx.reply(`${header}\n\n${intents.map(intentPreview).join("\n")}`, {
      parse_mode: HTML,
      reply_markup: new InlineKeyboard().text("✅ Saqlash", `ok:${id}`).text("❌ Bekor", `no:${id}`),
    });
    // 1 daqiqada javob berilmasa, so'rov ham, yuborilgan ovoz yoki rasm ham o'chadi (saqlanmaydi).
    vanish(deps, ctx, "view", sent.message_id, ctx.msg?.message_id);
  }

  /** "o'chir" deb yozilsa yoki aytilsa, oxirgi yozuv o'chiriladi. */
  async function undo(ctx: Context, text: string): Promise<boolean> {
    if (!/^(oxirgi\w* )?(yozuvni )?(o'chir\w*|bekor qil\w*)[.!]?$/.test(normalize(text))) return false;
    const [last] = repos.transactions.latest(1);
    vanish(deps, ctx, "brief", ctx.msg?.message_id);
    if (!last) {
      await say(ctx, "notice", "O'chiradigan yozuv yo'q.");
      return true;
    }
    repos.transactions.remove(last.id);
    await say(ctx, "notice", `🗑 O'chirildi: ${formatMoney(last.amount, last.currency)} ${escapeHtml(last.note)}`);
    return true;
  }

  bot.callbackQuery(/^ok:(\d+)$/, async (ctx) => {
    const pending = repos.pending.take<Pending>(Number(ctx.match[1]));
    await ctx.answerCallbackQuery(pending ? undefined : "Bu so'rov eskirgan");
    await ctx.editMessageReplyMarkup();
    vanish(deps, ctx, "brief", ctx.callbackQuery.message?.message_id, pending?.messageId);
    if (pending) await apply(ctx, pending.intents, pending.source);
  });

  bot.callbackQuery(/^no:(\d+)$/, async (ctx) => {
    const pending = repos.pending.take<Pending>(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("Bekor qilindi");
    await ctx.editMessageText("❌ Bekor qilindi");
    vanish(deps, ctx, "brief", ctx.callbackQuery.message?.message_id, pending?.messageId);
  });

  bot.on("message:text", async (ctx) => {
    const text = ctx.msg.text;
    if (text.startsWith("/")) {
      vanish(deps, ctx, "brief", ctx.msg.message_id);
      await say(ctx, "notice", "Bunday buyruq yo'q. /help");
      return;
    }
    const debtId = awaiting.debtId;
    awaiting.debtId = undefined;
    if (debtId && ctx.msg.reply_to_message) {
      const debt = repos.debts.find(debtId);
      const amount = findAmount(normalize(text));
      if (debt && amount) {
        repos.debts.pay(debtId, toMinor(amount.value, debt.currency), today(deps));
        const updated = repos.debts.find(debtId)!;
        vanish(deps, ctx, "brief", ctx.msg.message_id, ctx.msg.reply_to_message.message_id);
        await say(ctx, "brief", updated.closed ? "✅ Qarz to'liq yopildi" : debtText(updated));
        return;
      }
    }
    if (await undo(ctx, text)) return;
    const intents = parseMessage(text, context());
    if (!intents.length) {
      vanish(deps, ctx, "notice", ctx.msg.message_id);
      await say(ctx, "notice", "Summani topa olmadim. Masalan: <code>nonga 15 ming</code>. Batafsil: /help");
      return;
    }
    vanish(deps, ctx, "brief", ctx.msg.message_id);
    await apply(ctx, intents, "text");
  });

  bot.on("message:voice", async (ctx) => {
    await ctx.replyWithChatAction("typing");
    const text = await deps.speech.transcribe(await download(ctx, config.BOT_TOKEN));
    if (await undo(ctx, text)) return;
    const heard = `🎙 <i>${escapeHtml(text || "…")}</i>`;
    const intents = parseMessage(text, context());
    if (!intents.length) {
      vanish(deps, ctx, "notice", ctx.msg.message_id);
      // Nima eshitilganini o'qib ulgurish uchun uzoqroq turadi.
      const sent = await ctx.reply(`${heard}\n\nSummani tushunmadim. Qaytadan ayting yoki yozib yuboring.`, { parse_mode: HTML });
      vanish(deps, ctx, "view", sent.message_id);
      return;
    }
    await confirm(ctx, heard, intents, "voice");
  });

  const receipt = async (ctx: Context) => {
    const progress = await ctx.reply("🧾 Chek o'qilyapti…");
    vanish(deps, ctx, "brief", progress.message_id);
    const result = await deps.receipts.read(await download(ctx, config.BOT_TOKEN));
    const caption = ctx.msg?.caption ?? "";
    if (!result) {
      vanish(deps, ctx, "notice", ctx.msg?.message_id);
      await say(ctx, "notice", "Chekdagi summani o'qiy olmadim. Rasmni yorug'roqda, tekis qilib oling yoki summani yozing.");
      return;
    }
    const note = caption || "Chek";
    const category = detectCategory(normalize(caption || result.text), "expense", repos.keywords.all());
    const intent: Intent = {
      kind: "tx", type: "expense", amount: result.total, currency: "UZS", category, note, date: today(deps),
    };
    const header = result.via === "qr" ? "🧾 Soliq chekidan (QR)" : "🧾 Rasmdan o'qildi — summani tekshiring";
    await confirm(ctx, header, [intent], "receipt");
  };
  bot.on("message:photo", receipt);
  bot.on("message:document", async (ctx) => {
    if (ctx.msg.document.mime_type?.startsWith("image/")) await receipt(ctx);
    else await ctx.reply("Faqat rasm ko'rinishidagi chekni o'qiy olaman.");
  });
}
