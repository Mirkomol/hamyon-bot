import { Bot, type Context } from "grammy";
import { vanish, type Deps } from "./deps.js";
import { registerInput } from "./handlers/input.js";
import { registerLists } from "./handlers/lists.js";
import { registerReports } from "./handlers/reports.js";
import { sendHome } from "./home.js";
import { HELP, MENU } from "./views.js";

export function createBot(deps: Deps): Bot<Context> {
  const bot = new Bot(deps.config.BOT_TOKEN);
  const owner = deps.config.OWNER_ID;

  // Bot faqat egasiga xizmat qiladi. Boshqalarning xabarlari e'tiborsiz qoldiriladi.
  bot.use(async (ctx, next) => {
    if (ctx.chat?.type !== "private") return;
    if (owner === undefined) {
      await ctx.reply(`Sizning ID'ingiz: ${ctx.from?.id}\nUni .env faylidagi OWNER_ID ga yozib, botni qayta ishga tushiring.`);
      return;
    }
    if (ctx.from?.id === owner) await next();
  });

  const help = async (ctx: Context) => {
    vanish(deps, ctx, "brief", ctx.msg?.message_id);
    const sent = await ctx.reply(HELP, { parse_mode: "HTML" });
    vanish(deps, ctx, "view", sent.message_id);
  };
  bot.command("help", help);
  bot.command("start", async (ctx) => {
    vanish(deps, ctx, "brief", ctx.msg.message_id);
    await sendHome(deps, ctx.api);
  });
  bot.hears(MENU.help, help);

  // Qisman to'lov javobi kutilayotgan qarz (bitta foydalanuvchi uchun xotirada yetarli).
  const awaiting: { debtId?: number } = {};
  registerReports(bot, deps);
  registerLists(bot, deps, awaiting);
  registerInput(bot, deps, awaiting);

  bot.catch(async ({ error, ctx }) => {
    // To'liq ctx logga yozilmaydi: unda token va shaxsiy ma'lumot bor.
    console.error(`Update ${ctx.update.update_id} xatosi:`, error instanceof Error ? error.message : error);
    const sent = await ctx.reply("⚠️ Xatolik yuz berdi. Qaytadan urinib ko'ring.").catch(() => undefined);
    vanish(deps, ctx, "notice", sent?.message_id);
  });

  return bot;
}
