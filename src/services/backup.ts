import { mkdir, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import type { Db } from "../db/database.js";
import type { IsoDate } from "../domain/date.js";

const KEEP = 14;

/** Ishlab turgan bazadan xavfsiz nusxa oladi va eng so'nggi 14 tasini saqlaydi. */
export async function backupDatabase(db: Db, dataDir: string, today: IsoDate): Promise<string> {
  const dir = join(dataDir, "backups");
  await mkdir(dir, { recursive: true });
  const file = join(dir, `hamyon-${today}.db`);
  await db.backup(file);
  const old = (await readdir(dir)).filter((n) => /^hamyon-.*\.db$/.test(n)).sort().slice(0, -KEEP);
  await Promise.all(old.map((name) => rm(join(dir, name))));
  return file;
}
