import { InlineKeyboard, InputFile, type Composer, type Context } from "grammy";
import { categoryById } from "../../domain/categories.js";
import { periodOf, type PeriodKind } from "../../domain/date.js";
import { budgetChart, reportChart } from "../../services/charts.js";
import { backupDatabase } from "../../services/backup.js";
import { buildWorkbook } from "../../services/export.js";
import { budgetStatus, buildReport, type Report } from "../../services/reports.js";
import { today, type Deps } from "../deps.js";
import { budgetText, MENU, reportKeyboard, reportText } from "../views.js";

export function makeReport(deps: Deps, kind: PeriodKind, offset = 0): Report {
  const period = periodOf(kind, today(deps), offset);
  return buildReport(period, deps.repos.transactions.totals(period.from, period.to), deps.rates.current());
}

export async function sendReport(deps: Deps, ctx: Context, kind: PeriodKind, offset = 0): Promise<void> {
  const report = makeReport(deps, kind, offset);
  const markup = { parse_mode: "HTML" as const, reply_markup: reportKeyboard(kind, offset) };
  if (report.expense === 0 && report.income === 0) {
    await ctx.reply(`${reportText(report)}\n\nHali yozuv yo'q.`, markup);
    return;
  }
  await ctx.replyWithChatAction("upload_photo");
  await ctx.replyWithPhoto(new InputFile(reportChart(report), "hisobot.png"));
  await ctx.reply(reportText(report), markup);
}

export function registerReports(bot: Composer<Context>, deps: Deps): void {
  const openReport = (ctx: Context) => sendReport(deps, ctx, "month");
  bot.command("hisobot", openReport);
  bot.hears(MENU.report, openReport);

  bot.callbackQuery(/^rep:(day|month|year):(-?\d{1,3})$/, async (ctx) => {
    await ctx.answerCallbackQuery();
    await sendReport(deps, ctx, ctx.match[1] as PeriodKind, Number(ctx.match[2]));
  });

  const openBudget = async (ctx: Context) => {
    const report = makeReport(deps, "month");
    const statuses = budgetStatus(deps.repos.budgets.all(), report);
    if (!statuses.length) {
      await ctx.reply("Limit hali qo'yilmagan. Masalan: <code>oziq-ovqat limit 2 mln</code>", { parse_mode: "HTML" });
      return;
    }
    await ctx.replyWithPhoto(new InputFile(budgetChart(statuses, report.period.title), "byudjet.png"));
    const keyboard = new InlineKeyboard();
    for (const s of statuses) keyboard.text(`🗑 ${categoryById(s.category).name}`, `bdel:${s.category}`).row();
    await ctx.reply(budgetText(statuses), { parse_mode: "HTML", reply_markup: keyboard });
  };
  bot.command("byudjet", openBudget);
  bot.hears(MENU.budget, openBudget);
  bot.callbackQuery(/^bdel:(\w+)$/, async (ctx) => {
    deps.repos.budgets.remove(ctx.match[1]!);
    await ctx.answerCallbackQuery("Limit o'chirildi");
    await ctx.editMessageReplyMarkup();
  });

  const exportExcel = async (ctx: Context) => {
    const workbook = await buildWorkbook(deps.repos.transactions.list("0000-01-01", "9999-12-31"), deps.repos.debts.all());
    await ctx.replyWithDocument(new InputFile(workbook, `hamyon-${today(deps)}.xlsx`));
  };
  bot.command("eksport", exportExcel);
  bot.hears(MENU.export, exportExcel);

  bot.command("backup", async (ctx) => {
    const file = await backupDatabase(deps.db, deps.config.DATA_DIR, today(deps));
    await ctx.replyWithDocument(new InputFile(file), { caption: "Bazaning to'liq nusxasi. Ehtiyot saqlang." });
  });
}
