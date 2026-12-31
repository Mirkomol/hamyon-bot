import { createApp } from "./app.js";
import { startScheduler } from "./bot/scheduler.js";
import { ensureHome } from "./bot/home.js";
import { loadConfig } from "./config.js";
import { redact } from "./redact.js";

const config = loadConfig();
const { deps, bot } = createApp(config);

// Ushlanmagan xatolarda to'liq obyekt chop etilmaydi: tarmoq xatosi ichida token bo'lgan URL bor.
process.on("uncaughtException", (error) => {
  console.error("Kutilmagan xato:", redact(error.message, config.BOT_TOKEN));
  process.exit(1);
});

await bot.api.setMyCommands([
  { command: "hisobot", description: "Kunlik, oylik, yillik hisobot" },
  { command: "qarzlar", description: "Ochiq qarzlar" },
  { command: "byudjet", description: "Oylik limitlar" },
  { command: "doimiy", description: "Doimiy to'lovlar" },
  { command: "jamgarma", description: "Jamg'arma maqsadlari" },
  { command: "oxirgi", description: "Oxirgi yozuvlar" },
  { command: "eksport", description: "Excel faylga chiqarish" },
  { command: "backup", description: "Baza nusxasi" },
  { command: "help", description: "Yordam" },
]);

// Bot profilidagi matnlar: chat ochilganda va ulashilganda ko'rinadi.
await bot.api.setMyShortDescription("Shaxsiy pul nazoratchisi: chiqim, kirim, qarz va hisobotlar.");
await bot.api.setMyDescription(
  "💰 Hamyon — shaxsiy pul nazoratchingiz.\n\n✍️ Yozing: nonga 15 ming\n🎙 Gapiring yoki 🧾 chek rasmini tashlang\n📊 Grafikli hisobot oling\n💳 Qarzlarni unutmang",
);

// Egasi hali botga yozmagan bo'lsa xato beradi: bunda /start bosilganda yuboriladi.
await ensureHome(deps, bot.api).catch(() => console.warn("Menyu xabari yuborilmadi, /start yozing."));

const stopScheduler = startScheduler(deps, bot.api);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopScheduler();
    void bot.stop().then(() => deps.db.close());
  });
}

await bot.start({ onStart: (me) => console.log(`@${me.username} ishga tushdi`) });
