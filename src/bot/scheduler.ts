import { InputFile, type Api } from "grammy";
import { parts, periodOf } from "../domain/date.js";
import { backupDatabase } from "../services/backup.js";
import { reportChart } from "../services/charts.js";
import { debtsToRemind, recurringDue } from "../services/reminders.js";
import { periodKey } from "../services/ledger.js";
import { hour, today, type Deps } from "./deps.js";
import { makeReport } from "./handlers/reports.js";
import { debtKeyboard, debtText, dueLabel, recurringKeyboard, recurringText, reportText } from "./views.js";

const MORNING = 9;
const EVENING = 21;
const TICK_MS = 5 * 60_000;
const HTML = "HTML" as const;

export async function tick(deps: Deps, api: Api): Promise<void> {
  const owner = deps.config.OWNER_ID;
  if (owner === undefined) return;
  const { repos } = deps;
  const date = today(deps);
  const now = hour(deps);

  // Kalit yozib qo'yilgani uchun bot qayta ishga tushsa ham eslatma takrorlanmaydi.
  const once = async (key: string, action: () => Promise<unknown>) => {
    if (repos.sent.has(key)) return;
    await action();
    repos.sent.mark(key);
  };

  /** Eslatmalar ham 1 daqiqadan keyin o'chadi: ma'lumot /qarzlar va /doimiy ro'yxatlarida qoladi. */
  const vanishLater = (...messages: { message_id: number }[]) =>
    deps.cleaner.schedule(api, owner, messages.map((m) => m.message_id), "view");

  await deps.rates.refresh(date);
  await once(`backup:${date}`, () => backupDatabase(deps.db, deps.config.DATA_DIR, date));
  if (now < MORNING) return;

  for (const { debt, daysLeft } of debtsToRemind(repos.debts.open(), date)) {
    await once(`debt:${debt.id}:${date}`, async () => {
      vanishLater(
        await api.sendMessage(owner, `${dueLabel(daysLeft, debt.due!)}\n\n${debtText(debt)}`, { parse_mode: HTML, reply_markup: debtKeyboard(debt) }),
      );
    });
  }

  for (const item of recurringDue(repos.recurring.all(), date)) {
    await once(`rec:${item.id}:${periodKey(date)}`, async () => {
      vanishLater(
        await api.sendMessage(owner, recurringText(item), { parse_mode: HTML, reply_markup: recurringKeyboard(item, periodKey(date)) }),
      );
    });
  }

  if (parts(date).day === 1) {
    await once(`month:${periodKey(date)}`, async () => {
      const report = makeReport(deps, "month", -1);
      if (!report.expense && !report.income) return;
      const photo = await api.sendPhoto(owner, new InputFile(reportChart(report, deps.config.CHART_THEME), "oylik.png"));
      vanishLater(photo, await api.sendMessage(owner, reportText(report), { parse_mode: HTML }));
    });
  }

  if (now >= EVENING) {
    await once(`evening:${date}`, async () => {
      const { from, to } = periodOf("day", date);
      if (repos.transactions.list(from, to).length) return;
      vanishLater(await api.sendMessage(owner, "📝 Bugun hech narsa yozmadingiz. Chiqim bo'ldimi?"));
    });
  }
}

export function startScheduler(deps: Deps, api: Api): () => void {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick(deps, api);
    } catch (error) {
      console.error("Rejalashtiruvchi xatosi:", error instanceof Error ? error.message : error);
    } finally {
      running = false;
    }
  };
  void run();
  const timer = setInterval(run, TICK_MS);
  return () => clearInterval(timer);
}
