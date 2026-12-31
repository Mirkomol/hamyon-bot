# Hamyon — shaxsiy pul menejmenti Telegram boti

O'zbek tilida yozing, gapiring yoki chek rasmini tashlang: bot chiqim va kirimni saqlaydi,
grafikli hisobot beradi va qarzlarni eslatib turadi. Raspberry Pi 5'da ishlaydi. Ovoz va chek
qurilmaning o'zida o'qiladi, tashqi AI xizmati ishlatilmaydi.

## Imkoniyatlar

- **Matn:** `nonga 15 ming`, `kecha taksiga 5$`, `maosh 8 mln tushdi`
- **Ovoz:** Telegram'ning ochiq [TinyASR](https://github.com/dkaraush/tinyasr) o'zbek modeli
- **Chek:** QR-kod (ofd.soliq.uz), bo'lmasa Tesseract OCR
- **Hisobot:** kunlik, oylik, yillik; iOS uslubidagi kartochkali grafiklar (`CHART_THEME=dark` yoki `light`)
- **Toza chat:** amal xabarlari 5 soniyada, qolgan javoblar 1 daqiqada o'chadi (`AUTO_DELETE_SECONDS`); `o'chir` oxirgi yozuvni o'chiradi
- **Qarzlar:** muddat, qisman to'lov, eslatma
- **Reja:** oylik limitlar, doimiy to'lovlar, jamg'arma maqsadlari
- **Ma'lumot:** so'm va dollar (Markaziy bank kursi), Excel eksport, kunlik backup

Ovoz va chekdan olingan yozuv faqat siz **✅ Saqlash** tugmasini bosgandan keyin saqlanadi.

## O'rnatish (Raspberry Pi 5, 64-bit OS)

1. Telegram'da [@BotFather](https://t.me/BotFather) orqali bot yarating va token oling.
2. Docker o'rnating: [rasmiy qo'llanma](https://docs.docker.com/engine/install/debian/).
3. Loyihani yuklab oling va sozlang:

```bash
git clone https://github.com/Mirkomol/hamyon-bot.git
```

```bash
cd hamyon-bot && cp .env.example .env && nano .env
```

`BOT_TOKEN` ni yozing, `OWNER_ID` ni hozircha bo'sh qoldiring.

4. Sozlash skriptini ishga tushiring. U tokenni va ID'ingizni so'raydi (yuqoridagi `nano` qadami shart emas):

```bash
docker compose build && ./setup.sh
```

### Yangilash

```bash
git pull && docker compose up -d --build
```

### Loglar

```bash
docker compose logs -f bot
```

### Zaxira nusxa

Baza har kuni `data` volume ichidagi `backups/` papkasiga nusxalanadi (oxirgi 14 ta).
SD karta buzilishidan saqlanish uchun vaqti-vaqti bilan botga `/backup` yozib, faylni olib qo'ying.

## Maxfiylik va xavfsizlik

- Bot faqat `OWNER_ID` egasiga, faqat shaxsiy chatda javob beradi.
- Ovoz va rasm Telegram'dan Pi'ga yuklanadi va shu yerda o'qiladi.
- Tashqariga so'rov: Telegram, `cbu.uz` (kurs) va QR'li chek bo'lsa `ofd.soliq.uz`.
- `.env` va `data/` git'ga kirmaydi. Token tarqalib ketsa, @BotFather'da yangilang.
- `/backup` va `/eksport` fayllari Telegram chatingizda qoladi.

## Arxitektura

```
src/
  parser/        matnni niyatga aylantiradi (sof funksiyalar)
  domain/        pul, sana, kategoriyalar
  repositories/  SQL faqat shu yerda
  services/      amallar, hisobot, grafik, ovoz, chek, eslatma
  bot/           Telegram: handlerlar, ko'rinishlar, rejalashtiruvchi
  db/            SQLite va migratsiyalar
asr/             TinyASR uchun kichik C dasturi
tests/           parser, servislar va botning to'liq oqimi
```

Bog'liqlik bir tomonga: `bot → services → repositories → db`. Parser va domain hech narsaga bog'liq emas.
Pul butun sonda saqlanadi (so'm yoki sent).

## Dasturchilar uchun

```bash
npm install
```

```bash
npm run check
```

Ovoz va OCR uchun `ffmpeg`, `tesseract` va `hamyon-asr` kerak; ular Docker image ichida bor.

## Cheklovlar

- Chekdagi QR sahifasi va OCR natijasi turlicha bo'ladi: tasdiqlashdan oldin summani tekshiring.
- Qarzlar chiqim/kirim hisobiga qo'shilmaydi, alohida yuritiladi.

## Litsenziya

MIT. TinyASR va uning modellari Apache 2.0 (o'zbek modeli [Kotib AI](https://kotib.ai/) hamkorligida).
