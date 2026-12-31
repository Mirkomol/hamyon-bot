import type { Api } from "grammy";
import type { Deps } from "./deps.js";
import { mainKeyboard } from "./views.js";

const KEY = "home_message_id";
const TEXT = "💰 <b>Hamyon</b>\nChiqimni yozing, ayting yoki chek rasmini tashlang.\n<i>Yordam: /help</i>";

/**
 * Chatda doim qoladigan yagona xabar. Chat butunlay bo'shab qolsa, Telegram botni ro'yxatdan
 * olib tashlaydi va qayta "Start" so'raydi. Menyu tugmalari ham shu xabarga bog'langan.
 */
export async function sendHome(deps: Deps, api: Api): Promise<void> {
  const owner = deps.config.OWNER_ID;
  if (owner === undefined) return;
  const previous = deps.repos.settings.get(KEY);
  const sent = await api.sendMessage(owner, TEXT, { parse_mode: "HTML", reply_markup: mainKeyboard, disable_notification: true });
  deps.repos.settings.set(KEY, String(sent.message_id));
  // Yangisi yuborilgandan keyin eskisi o'chiriladi: chat bir lahza ham bo'sh qolmaydi.
  if (previous) await api.deleteMessage(owner, Number(previous)).catch(() => {});
}

/** Bot ishga tushganda doimiy xabar hali yo'q bo'lsa, yuboradi. */
export async function ensureHome(deps: Deps, api: Api): Promise<void> {
  if (!deps.repos.settings.get(KEY)) await sendHome(deps, api);
}
