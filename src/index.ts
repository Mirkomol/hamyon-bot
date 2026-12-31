import { createApp } from "./app.js";
import { startScheduler } from "./bot/scheduler.js";
import { loadConfig } from "./config.js";

const { deps, bot } = createApp(loadConfig());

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

const stopScheduler = startScheduler(deps, bot.api);

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    stopScheduler();
    void bot.stop().then(() => deps.db.close());
  });
}

await bot.start({ onStart: (me) => console.log(`@${me.username} ishga tushdi`) });
