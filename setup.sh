#!/usr/bin/env bash
# Hamyon botini sozlaydi: token va ID'ni so'raydi, .env yozadi va botni ishga tushiradi.
set -euo pipefail
cd "$(dirname "$0")"

bold() { printf '\n\033[1m%s\033[0m\n' "$1"; }

bold "💰 Hamyon botini sozlash"
echo "1) Telegram'da @BotFather ga /newbot yozing va token oling."
echo "2) Tokenni pastga qo'ying (xavfsizlik uchun ekranda ko'rinmaydi)."

token=""
until [[ "$token" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]]; do
  read -rsp "Token: " token
  echo
  [[ "$token" =~ ^[0-9]+:[A-Za-z0-9_-]{30,}$ ]] || echo "Bu tokenga o'xshamaydi, qaytadan urinib ko'ring."
done

write_env() {
  (
    umask 077
    printf 'BOT_TOKEN=%s\nOWNER_ID=%s\nTZ_NAME=Asia/Tashkent\nASR_LANG=uz-Latn\n' "$token" "$1" > .env
  )
}

write_env ""
bold "🚀 Bot ishga tushirilmoqda..."
docker compose up -d

bold "Endi Telegram'da botingizga /start yozing: u ID raqamingizni aytadi."
owner=""
until [[ "$owner" =~ ^[0-9]{5,}$ ]]; do
  read -rp "ID raqamingiz: " owner
done

write_env "$owner"
docker compose up -d --force-recreate

bold "✅ Tayyor! Botga /help yozib ko'ring."
docker compose logs --tail 3 bot
