import { InlineKeyboard, InputFile, type Composer, type Context } from "grammy";
import { categoryById } from "../../domain/categories.js";
import { periodOf, type PeriodKind } from "../../domain/date.js";
import { budgetChart, reportChart } from "../../services/charts.js";
import { backupDatabase } from "../../services/backup.js";
import { buildWorkbook } from "../../services/export.js";
import { budgetStatus, buildReport, type Report } from "../../services/reports.js";
import { today, vanish, type Deps } from "../deps.js";
import { budgetText, MENU, reportKeyboard, reportText } from "../views.js";

export function makeReport(deps: Deps, kind: PeriodKind, offset = 0): Report {
  const period = periodOf(kind, today(deps), offset);
  return buildReport(period, deps.repos.transactions.totals(period.from, period.to), deps.rates.current());
}

export async function sendReport(deps: Deps, ctx: Context, kind: PeriodKind, offset = 0): Promise<void> {
  const report = makeReport(deps, kind, offset);
  const markup = { parse_mode: "HTML" as const, reply_markup: reportKeyboard(kind, offset) };
  if (report.expense === 0 && report.income === 0) {
    const empty = await ctx.reply(`${reportText(report)}\n\nHali yozuv yo'q.`, markup);
    vanish(deps, ctx, "view", empty.message_id);
    return;
  }
  await ctx.replyWithChatAction("upload_photo");
  const photo = await ctx.replyWithPhoto(new InputFile(reportChart(report, deps.config.CHART_THEME), "hisobot.png"));
  const text = await ctx.reply(reportText(report), markup);
  vanish(deps, ctx, "view", photo.message_id, text.message_id);
}

export function registerReports(bot: Composer<Context>, deps: Deps): void {
  const openReport = async (ctx: Context) => {
    vanish(deps, ctx, "brief", ctx.msg?.message_id);
    await sendReport(deps, ctx, "month");
  };
  bot.command("hisobot", openReport);
  bot.hears(MENU.report, openReport);

  bot.callbackQuery(/^rep:(day|month|year):(-?\d{1,3})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    // Yangi davr ochilganda eski hisobot darrov keraksiz bo'ladi.
    vanish(deps, ctx, "brief", ctx.callbackQuery.message?.message_id);
    await sendReport(deps, ctx, ctx.match[1] as PeriodKind, Number(ctx.match[2]));
  });

  const openBudget = async (ctx: Context) => {
    vanish(deps, ctx, "brief", ctx.msg?.message_id);
    const report = makeReport(deps, "month");
    const statuses = budgetStatus(deps.repos.budgets.all(), report);
    if (!statuses.length) {
      const hint = await ctx.reply("Limit hali qo'yilmagan. Masalan: <code>oziq-ovqat limit 2 mln</code>", { parse_mode: "HTML" });
      vanish(deps, ctx, "notice", hint.message_id);
      return;
    }
    const chart = await ctx.replyWithPhoto(new InputFile(budgetChart(statuses, report.period.title, deps.config.CHART_THEME), "byudjet.png"));
    const keyboard = new InlineKeyboard();
    for (const s of statuses) keyboard.text(`🗑 ${categoryById(s.category).name}`, `bdel:${s.category}`).row();
    const list = await ctx.reply(budgetText(statuses), { parse_mode: "HTML", reply_markup: keyboard });
    vanish(deps, ctx, "view", chart.message_id, list.message_id);
  };
  bot.command("byudjet", openBudget);
  bot.hears(MENU.budget, openBudget);
  bot.callbackQuery(/^bdel:(\w+)$/, async (ctx) => {
    deps.repos.budgets.remove(ctx.match[1]!);
    await ctx.answerCallbackQuery("Limit o'chirildi");
    await ctx.editMessageReplyMarkup();
  });

  const exportExcel = async (ctx: Context) => {
    vanish(deps, ctx, "brief", ctx.msg?.message_id);
    const workbook = await buildWorkbook(deps.repos.transactions.list("0000-01-01", "9999-12-31"), deps.repos.debts.all());
    const sent = await ctx.replyWithDocument(new InputFile(workbook, `hamyon-${today(deps)}.xlsx`), {
      caption: "1 daqiqadan keyin o'chadi — kerak bo'lsa saqlab oling.",
    });
    vanish(deps, ctx, "view", sent.message_id);
  };
  bot.command("eksport", exportExcel);
  bot.hears(MENU.export, exportExcel);

  bot.command("backup", async (ctx) => {
    vanish(deps, ctx, "brief", ctx.msg.message_id);
    const file = await backupDatabase(deps.db, deps.config.DATA_DIR, today(deps));
    const sent = await ctx.replyWithDocument(new InputFile(file), {
      caption: "Bazaning to'liq nusxasi. 1 daqiqadan keyin o'chadi — faylni saqlab oling.",
    });
    vanish(deps, ctx, "view", sent.message_id);
  });
}
