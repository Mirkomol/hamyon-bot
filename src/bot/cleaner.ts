import type { Api } from "grammy";

/** brief — bajarilgan amal, notice — xato yoki ogohlantirish, view — qolgan javoblar: ro'yxat, hisobot, fayl, yordam (1 daqiqa). */
export type Lifetime = "brief" | "notice" | "view";

/**
 * Chat to'lib ketmasligi uchun xabarlarni biroz vaqtdan keyin o'chiradi.
 * Bot qayta ishga tushsa, kutayotgan o'chirishlar bekor bo'ladi (xabar chatda qoladi, xolos).
 */
export class Cleaner {
  private readonly timers = new Map<string, NodeJS.Timeout>();
  private readonly seconds: Record<Lifetime, number>;

  /** `briefSeconds` = 0 bo'lsa hech narsa o'chirilmaydi. */
  constructor(briefSeconds: number) {
    this.seconds = { brief: briefSeconds, notice: briefSeconds * 3, view: briefSeconds * 12 };
  }

  /** Qayta chaqirilsa, shu xabarning muddati yangidan boshlanadi. */
  schedule(api: Api, chatId: number, messageIds: (number | undefined)[], lifetime: Lifetime = "brief"): void {
    const delay = this.seconds[lifetime];
    if (!delay) return;
    for (const id of messageIds) {
      if (id === undefined) continue;
      const key = `${chatId}:${id}`;
      clearTimeout(this.timers.get(key));
      const timer = setTimeout(() => {
        this.timers.delete(key);
        api.deleteMessage(chatId, id).catch(() => {}); // allaqachon o'chirilgan bo'lishi mumkin
      }, delay * 1000);
      timer.unref();
      this.timers.set(key, timer);
    }
  }
}
