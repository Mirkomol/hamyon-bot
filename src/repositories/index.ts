import type { Db } from "../db/database.js";
import { DebtRepository } from "./debts.js";
import { BudgetRepository, GoalRepository, RecurringRepository } from "./planning.js";
import { KeywordRepository, PendingRepository, RateRepository, SentRepository, SettingRepository } from "./system.js";
import { TransactionRepository } from "./transactions.js";

export function createRepositories(db: Db) {
  return {
    transactions: new TransactionRepository(db),
    debts: new DebtRepository(db),
    budgets: new BudgetRepository(db),
    recurring: new RecurringRepository(db),
    goals: new GoalRepository(db),
    keywords: new KeywordRepository(db),
    pending: new PendingRepository(db),
    sent: new SentRepository(db),
    rates: new RateRepository(db),
    settings: new SettingRepository(db),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
