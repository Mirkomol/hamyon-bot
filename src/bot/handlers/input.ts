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
import { today, type Deps } from "../deps.js";
import { debtKeyboard, debtText, escapeHtml, goalText, intentPreview, recurringText, txKeyboard, txText } from "../views.js";
import { makeReport } from "./reports.js";

const HTML = "HTML" as const;
const MAX_FILE_BYTES = 10 * 1024 * 1024;

interface Pending {
  intents: Intent[];
  source: TxSource;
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

  async function show(ctx: Context, outcome: Outcome): Promise<void> {
    switch (outcome.kind) {
      case "tx": {
        await ctx.reply(txText(outcome.record), { parse_mode: HTML, reply_markup: txKeyboard(outcome.record) });
        if (outcome.record.type !== "expense") return;
        const budgets = repos.budgets.all().filter((b) => b.category === outcome.record.category);
        const [status] = budgetStatus(budgets, makeReport(deps, "month"));
        const warning = status && budgetWarning(status);
        if (warning) await ctx.reply(warning);
        return;
      }
      case "debt":
        await ctx.reply(`✅ Saqlandi\n${debtText(outcome.record)}`, { parse_mode: HTML, reply_markup: debtKeyboard(outcome.record) });
        return;
      case "budget": {
        const c = categoryById(outcome.record.category);
        await ctx.reply(`🎯 ${c.emoji} ${c.name}: oyiga ${formatMoney(outcome.record.amount, "UZS")} limit qo'yildi`);
        return;
      }
      case "recurring":
        await ctx.reply(`✅ Saqlandi\n${recurringText(outcome.record)}`, { parse_mode: HTML });
        return;
      case "goal":
        await ctx.reply(goalText(outcome.record), { parse_mode: HTML });
        return;
      case "problem":
        await ctx.reply(outcome.message);
    }
  }

  async function apply(ctx: Context, intents: Intent[], source: TxSource): Promise<void> {
    for (const intent of intents) await show(ctx, ledger.apply(intent, source, today(deps)));
  }

  async function confirm(ctx: Context, header: string, intents: Intent[], source: TxSource): Promise<void> {
    const id = repos.pending.put({ intents, source } satisfies Pending);
    await ctx.reply(`${header}\n\n${intents.map(intentPreview).join("\n")}`, {
      parse_mode: HTML,
      reply_markup: new InlineKeyboard().text("✅ Saqlash", `ok:${id}`).text("❌ Bekor", `no:${id}`),
    });
  }

  bot.callbackQuery(/^ok:(\d+)$/, async (ctx) => {
    const pending = repos.pending.take<Pending>(Number(ctx.match[1]));
    await ctx.answerCallbackQuery(pending ? undefined : "Bu so'rov eskirgan");
    await ctx.editMessageReplyMarkup();
    if (pending) await apply(ctx, pending.intents, pending.source);
  });

  bot.callbackQuery(/^no:(\d+)$/, async (ctx) => {
    repos.pending.take(Number(ctx.match[1]));
    await ctx.answerCallbackQuery("Bekor qilindi");
    await ctx.editMessageText("❌ Bekor qilindi");
  });

  bot.on("message:text", async (ctx) => {
    const text = ctx.msg.text;
    if (text.startsWith("/")) {
      await ctx.reply("Bunday buyruq yo'q. /help");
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
        await ctx.reply(updated.closed ? "✅ Qarz to'liq yopildi" : debtText(updated), { parse_mode: HTML });
        return;
      }
    }
    const intents = parseMessage(text, context());
    if (!intents.length) {
      await ctx.reply("Summani topa olmadim. Masalan: <code>nonga 15 ming</code>. Batafsil: /help", { parse_mode: HTML });
      return;
    }
    await apply(ctx, intents, "text");
  });

  bot.on("message:voice", async (ctx) => {
    await ctx.replyWithChatAction("typing");
    const text = await deps.speech.transcribe(await download(ctx, config.BOT_TOKEN));
    const heard = `🎙 <i>${escapeHtml(text || "…")}</i>`;
    const intents = parseMessage(text, context());
    if (!intents.length) {
      await ctx.reply(`${heard}\n\nSummani tushunmadim. Qaytadan ayting yoki yozib yuboring.`, { parse_mode: HTML });
      return;
    }
    await confirm(ctx, heard, intents, "voice");
  });

  const receipt = async (ctx: Context) => {
    await ctx.reply("🧾 Chek o'qilyapti…");
    const result = await deps.receipts.read(await download(ctx, config.BOT_TOKEN));
    const caption = ctx.msg?.caption ?? "";
    if (!result) {
      await ctx.reply("Chekdagi summani o'qiy olmadim. Rasmni yorug'roqda, tekis qilib oling yoki summani yozing.");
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
