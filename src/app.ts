import { join } from "node:path";
import { createBot } from "./bot/bot.js";
import { Cleaner } from "./bot/cleaner.js";
import type { Deps } from "./bot/deps.js";
import type { Config } from "./config.js";
import { openDatabase } from "./db/database.js";
import { createRepositories } from "./repositories/index.js";
import { Ledger } from "./services/ledger.js";
import { RateService } from "./services/rates.js";
import { ReceiptService } from "./services/receipt.js";
import { SpeechService } from "./services/speech.js";

/** Barcha bog'liqliklar shu yerda yig'iladi. */
export function createApp(config: Config) {
  const db = openDatabase(join(config.DATA_DIR, "hamyon.db"));
  const repos = createRepositories(db);
  const rates = new RateService(repos.rates);
  const deps: Deps = {
    config,
    db,
    repos,
    rates,
    ledger: new Ledger(repos, () => rates.current()),
    speech: new SpeechService({ bin: config.ASR_BIN, modelsDir: config.MODELS_DIR, lang: config.ASR_LANG }),
    receipts: new ReceiptService(),
    cleaner: new Cleaner(config.AUTO_DELETE_SECONDS),
  };
  return { deps, bot: createBot(deps) };
}
