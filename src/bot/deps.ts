import type { Config } from "../config.js";
import type { Db } from "../db/database.js";
import { hourIn, todayIn } from "../domain/date.js";
import type { Repositories } from "../repositories/index.js";
import type { Ledger } from "../services/ledger.js";
import type { RateService } from "../services/rates.js";
import type { ReceiptService } from "../services/receipt.js";
import type { SpeechService } from "../services/speech.js";

export interface Deps {
  config: Config;
  db: Db;
  repos: Repositories;
  ledger: Ledger;
  rates: RateService;
  speech: SpeechService;
  receipts: ReceiptService;
}

export const today = (deps: Deps): string => todayIn(deps.config.TZ_NAME);
export const hour = (deps: Deps): number => hourIn(deps.config.TZ_NAME);
