import { z } from "zod";
import type { IsoDate } from "../domain/date.js";
import type { RateRepository } from "../repositories/system.js";

const CBU_URL = "https://cbu.uz/uz/arkhiv-kursov-valyut/json/USD/";
const response = z.array(z.object({ Rate: z.coerce.number().positive() })).min(1);

/** O'zbekiston Markaziy banki dollar kursi. So'rovda shaxsiy ma'lumot yuborilmaydi. */
export class RateService {
  constructor(
    private readonly repository: RateRepository,
    private readonly fetcher: typeof fetch = fetch,
  ) {}

  /** Kurs hali olinmagan bo'lsa `null`. */
  current(): number | null {
    return this.repository.latest()?.usd ?? null;
  }

  async refresh(today: IsoDate): Promise<void> {
    if (this.repository.latest()?.date === today) return;
    try {
      const res = await this.fetcher(CBU_URL, { signal: AbortSignal.timeout(10_000) });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const [first] = response.parse(await res.json());
      this.repository.save(today, first!.Rate);
    } catch (error) {
      console.warn("Kursni olib bo'lmadi, oxirgi saqlangani ishlatiladi:", error);
    }
  }
}
