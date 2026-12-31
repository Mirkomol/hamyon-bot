import { InlineKeyboard, Keyboard } from "grammy";
import { categoriesOf, categoryById } from "../domain/categories.js";
import { formatDate, type IsoDate, type PeriodKind } from "../domain/date.js";
import { formatMoney } from "../domain/money.js";
import type { Intent } from "../parser/parse.js";
import type { Debt } from "../repositories/debts.js";
import type { Goal, Recurring } from "../repositories/planning.js";
import type { Transaction } from "../repositories/transactions.js";
import type { BudgetStatus, Report } from "../services/reports.js";

export const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const MENU = {
  report: "📊 Hisobot",
  debts: "💳 Qarzlar",
  budget: "🎯 Byudjet",
  recurring: "🔁 Doimiy",
  goals: "🏦 Jamg'arma",
  latest: "🧾 Oxirgilar",
  export: "📁 Excel",
  help: "❓ Yordam",
} as const;

export const mainKeyboard = new Keyboard()
  .text(MENU.report).text(MENU.debts).row()
  .text(MENU.budget).text(MENU.recurring).row()
  .text(MENU.goals).text(MENU.latest).row()
  .text(MENU.export).text(MENU.help)
  .resized()
  .persistent();

export const HELP = `<b>Hamyon — pul nazoratchingiz</b>

Yozing, ovozli xabar yuboring yoki chek rasmini tashlang.
Chat to'lib ketmasligi uchun xabarlar o'zi o'chadi. Yozuvlar o'chmaydi.

<b>Xatoni tuzatish</b>
• <code>o'chir</code> — oxirgi yozuvni o'chiradi
• «🧾 Oxirgilar» — istalganini o'chirish yoki kategoriyasini o'zgartirish

<b>Chiqim va kirim</b>
• nonga 15 ming
• kecha taksiga 5$
• nonga 6 ming, go'shtga 90 ming
• maosh 8 mln tushdi

<b>Qarz</b>
• Alidan 500 ming qarz oldim 15-yanvargacha
• Valiga 100$ qarz berdim

<b>Reja</b>
• oziq-ovqat limit 2 mln
• har oy 5-kuni ijara 2 mln
• maqsad noutbuk 10 mln
• jamg'armaga noutbuk 500 ming

/hisobot /qarzlar /byudjet /doimiy /jamgarma /oxirgi /eksport /backup`;

const signed = (type: "expense" | "income", amount: number, currency: Transaction["currency"]) =>
  `${type === "expense" ? "−" : "+"}${formatMoney(amount, currency)}`;

export function txText(tx: Transaction): string {
  const category = categoryById(tx.category);
  const note = tx.note ? ` · ${escapeHtml(tx.note)}` : "";
  return `<b>${signed(tx.type, tx.amount, tx.currency)}</b>\n${category.emoji} ${category.name}${note}\n<i>${formatDate(tx.date)}</i>`;
}

export function txKeyboard(tx: Transaction): InlineKeyboard {
  return new InlineKeyboard().text("✏️ Kategoriya", `cat:${tx.id}`).text("🗑 O'chirish", `del:${tx.id}`);
}

export function categoryKeyboard(tx: Transaction): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  categoriesOf(tx.type).forEach((c, i) => {
    keyboard.text(`${c.emoji} ${c.name}`, `setcat:${tx.id}:${c.id}`);
    if (i % 2 === 1) keyboard.row();
  });
  return keyboard;
}

export function intentPreview(intent: Intent): string {
  const money = `<b>${formatMoney(intent.amount, intent.currency)}</b>`;
  switch (intent.kind) {
    case "tx": {
      const c = categoryById(intent.category);
      const note = intent.note ? ` — ${escapeHtml(intent.note)}` : "";
      return `${intent.type === "expense" ? "➖" : "➕"} ${money} · ${c.emoji} ${c.name}${note} (${formatDate(intent.date)})`;
    }
    case "debt": {
      const due = intent.due ? `, muddat: ${formatDate(intent.due)}` : "";
      return `💳 ${intent.direction === "owe" ? "Qarz oldim" : "Qarz berdim"}: ${escapeHtml(intent.person)} ${money}${due}`;
    }
    case "repay":
      return `↩️ Qarz qaytarish ${money}`;
    case "budget":
      return `🎯 ${categoryById(intent.category).name} uchun oylik limit ${money}`;
    case "recurring":
      return `🔁 Har oy ${intent.day}-kuni: ${escapeHtml(intent.title)} ${money}`;
    case "goal_new":
      return `🏦 Yangi maqsad: ${escapeHtml(intent.name)} ${money}`;
    case "goal_add":
      return `🏦 Jamg'armaga qo'shish: ${escapeHtml(intent.name)} ${money}`;
  }
}

export function debtText(debt: Debt): string {
  const who = debt.direction === "owe" ? `🔴 Men qarzdorman: <b>${escapeHtml(debt.person)}</b>` : `🟢 Menga qarzdor: <b>${escapeHtml(debt.person)}</b>`;
  const left = formatMoney(debt.amount - debt.paid, debt.currency);
  const partial = debt.paid ? ` (jami ${formatMoney(debt.amount, debt.currency)})` : "";
  const due = debt.due ? `\n📅 Muddat: ${formatDate(debt.due)}` : "";
  return `${who}\nQolgan: <b>${left}</b>${partial}${due}`;
}

export function debtKeyboard(debt: Debt): InlineKeyboard {
  return new InlineKeyboard()
    .text("✅ Yopildi", `dclose:${debt.id}`)
    .text("➗ Qisman", `dpart:${debt.id}`)
    .text("🗑", `ddel:${debt.id}`);
}

export function recurringText(item: Recurring): string {
  const c = categoryById(item.category);
  const sign = item.type === "expense" ? "➖" : "➕";
  return `🔁 Har oy ${item.day}-kuni\n${sign} <b>${formatMoney(item.amount, item.currency)}</b> · ${c.emoji} ${escapeHtml(item.title)}`;
}

export function recurringKeyboard(item: Recurring, period: string): InlineKeyboard {
  const keyboard = new InlineKeyboard();
  if (item.done_period !== period) keyboard.text("✅ Yozish", `rpay:${item.id}`).text("⏭ O'tkazish", `rskip:${item.id}`);
  return keyboard.text("🗑", `rdel:${item.id}`);
}

export function progressBar(ratio: number): string {
  const filled = Math.min(10, Math.max(0, Math.floor(ratio * 10)));
  return "▓".repeat(filled) + "░".repeat(10 - filled);
}

export function goalText(goal: Goal): string {
  const ratio = goal.saved / goal.target;
  return `🏦 <b>${escapeHtml(goal.name)}</b>\n${progressBar(ratio)} ${Math.round(ratio * 100)}%\n${formatMoney(goal.saved, goal.currency)} / ${formatMoney(goal.target, goal.currency)}`;
}

export function budgetText(statuses: BudgetStatus[]): string {
  return statuses
    .map((s) => {
      const c = categoryById(s.category);
      return `<blockquote>${c.emoji} <b>${c.name}</b>\n${progressBar(s.ratio)} ${Math.round(s.ratio * 100)}%\n${formatMoney(s.spent, "UZS")} / ${formatMoney(s.limit, "UZS")}</blockquote>`;
    })
    .join("\n");
}

export function reportText(report: Report): string {
  const lines = [
    `<b>${report.period.title.charAt(0).toUpperCase() + report.period.title.slice(1)}</b>`,
    `<blockquote>🟢 Kirim: <b>${formatMoney(report.income, "UZS")}</b>`,
    `🔴 Chiqim: <b>${formatMoney(report.expense, "UZS")}</b>`,
    `⚪️ Farq: <b>${formatMoney(report.income - report.expense, "UZS")}</b></blockquote>`,
  ];
  if (report.categories.length) {
    const rows = report.categories.map((item) => {
      const c = categoryById(item.id);
      return `${c.emoji} ${c.name} — ${formatMoney(item.amount, "UZS")} · ${Math.round(item.share * 100)}%`;
    });
    lines.push(`<blockquote expandable>${rows.join("\n")}</blockquote>`);
  }
  if (report.usdSkipped) lines.push("⚠️ Dollar kursi olinmagan, dollarli yozuvlar hisobga kirmadi.");
  else if (report.usdRate) lines.push(`<i>$1 = ${formatMoney(Math.round(report.usdRate), "UZS")}</i>`);
  return lines.join("\n");
}

export function reportKeyboard(kind: PeriodKind, offset: number): InlineKeyboard {
  const tab = (value: PeriodKind, label: string) => (value === kind ? `● ${label}` : label);
  const keyboard = new InlineKeyboard()
    .text(tab("day", "Kun"), "rep:day:0")
    .text(tab("month", "Oy"), "rep:month:0")
    .text(tab("year", "Yil"), "rep:year:0")
    .row()
    .text("‹ Oldingi", `rep:${kind}:${offset - 1}`);
  if (offset < 0) keyboard.text("Keyingi ›", `rep:${kind}:${offset + 1}`);
  return keyboard;
}

export function dueLabel(daysLeft: number, due: IsoDate): string {
  if (daysLeft === 0) return "⏰ Bugun qarz muddati!";
  if (daysLeft > 0) return `⏰ Qarz muddatiga ${daysLeft} kun qoldi (${formatDate(due)})`;
  return `❗️ Qarz muddati ${-daysLeft} kun oldin o'tgan`;
}
