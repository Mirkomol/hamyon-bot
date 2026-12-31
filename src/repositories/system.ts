import type { Db } from "../db/database.js";
import type { IsoDate } from "../domain/date.js";

export class KeywordRepository {
  constructor(private readonly db: Db) {}

  learn(word: string, category: string): void {
    this.db
      .prepare("INSERT INTO keywords (word, category) VALUES (?, ?) ON CONFLICT (word) DO UPDATE SET category = excluded.category")
      .run(word, category);
  }

  all(): Map<string, string> {
    const rows = this.db.prepare("SELECT word, category FROM keywords").all() as { word: string; category: string }[];
    return new Map(rows.map((r) => [r.word, r.category]));
  }
}

/** Tasdiqlanishini kutayotgan amallar (ovoz va chekdan olinganlar). */
export class PendingRepository {
  constructor(private readonly db: Db) {}

  put(payload: unknown): number {
    this.db.prepare("DELETE FROM pending WHERE created_at < datetime('now', '-7 days')").run();
    return Number(this.db.prepare("INSERT INTO pending (payload) VALUES (?)").run(JSON.stringify(payload)).lastInsertRowid);
  }

  /** Bir marta beradi: tugma ikki marta bosilsa, ikkinchi safar `undefined`. */
  take<T>(id: number): T | undefined {
    const row = this.db.prepare("DELETE FROM pending WHERE id = ? RETURNING payload").get(id) as { payload: string } | undefined;
    return row ? (JSON.parse(row.payload) as T) : undefined;
  }
}

export class SentRepository {
  constructor(private readonly db: Db) {}

  has(key: string): boolean {
    return this.db.prepare("SELECT 1 FROM sent WHERE key = ?").get(key) !== undefined;
  }

  mark(key: string): void {
    this.db.prepare("INSERT OR IGNORE INTO sent (key) VALUES (?)").run(key);
  }
}

export class RateRepository {
  constructor(private readonly db: Db) {}

  save(date: IsoDate, usd: number): void {
    this.db.prepare("INSERT OR REPLACE INTO rates (date, usd) VALUES (?, ?)").run(date, usd);
  }

  latest(): { date: IsoDate; usd: number } | undefined {
    return this.db.prepare("SELECT date, usd FROM rates ORDER BY date DESC LIMIT 1").get() as
      | { date: IsoDate; usd: number }
      | undefined;
  }
}

export class SettingRepository {
  constructor(private readonly db: Db) {}

  get(key: string): string | undefined {
    const row = this.db.prepare("SELECT value FROM settings WHERE key = ?").get(key) as { value: string } | undefined;
    return row?.value;
  }

  set(key: string, value: string): void {
    this.db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)").run(key, value);
  }
}
