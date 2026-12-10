# AI CONTENT: Telegram bot va Mini App

Kontent yaratuvchilar, videograflar, SMM mutaxassislari va tadbirkorlar uchun Telegram ichida ishlaydigan AI yordamchi.
Ikki qismdan iborat:

- **Bot.** Tezkor ishlar shu yerda bajariladi: g‘oya, ssenariy, caption yoki hook olish, AI bilan suhbat, ovozli xabar, eslatmalar, to‘lov va jamoaga taklif.
- **Mini App.** Bot ichida ochiladigan to‘liq ilova: barcha vositalar, kontent kalendar, trendlar, kutubxona, tarif, jamoa, statistika va admin panel.

Alohida sayt yo‘q. Ilova faqat Telegram ichida ochiladi. Brauzerda ochilsa, “Telegramda ochish” sahifasi chiqadi.

## Bot nima qila oladi

| Funksiya | Tafsilot |
|---|---|
| Menyu | /start: salomlashish va tugmalar (Ilovani ochish, Reels, Ssenariy, Caption, Hook, TikTok, Reklama, AI chat, Rejalarim, Tarif, Til) |
| Tezkor vositalar | Tugma bosiladi, mavzu yoziladi (yoki ovozli xabar yuboriladi), natija chatga keladi. Natija ostida 🔁 Yana, ⭐ Saqlash va 📱 Ilovada ochish tugmalari bo‘ladi |
| AI chat | Istalgan xabarga AI javob beradi va suhbat kontekstini eslab qoladi. /new yangi suhbat boshlaydi |
| Ovozli xabar | Pro tarifida: ovoz matnga aylantiriladi va AI javob beradi |
| Eslatmalar | Kalendardagi postlar vaqti kelganda bot xabar yuboradi, xabarda kalendarni ochish tugmasi bor |
| To‘lov | /plan: Telegram Stars ⭐ orqali. Oylik tarif har 30 kunda avtomatik yangilanadi, yillik tarif bir martalik to‘lov |
| Jamoa | Taklif havolasi `t.me/<bot>?start=team_<kod>`. Bosilganda “Qo‘shilish” tugmasi chiqadi |
| Til | /lang: o‘zbek, rus yoki ingliz. Birinchi kirishda Telegram tilidan aniqlanadi |
| Admin | Statistika uchun /stats (oxirida tezlik qatori: baza javob vaqti, server hududi, AI modeli). Ommaviy xabar (broadcast) Mini App’dagi admin paneldan yuboriladi |

## Mini App nima qila oladi

21 ta AI vosita (Reels, TikTok va Shorts g‘oyalari, ssenariy, reklama matni, caption, hook, CTA, kontent reja, montaj, musiqa, shot-list, SRT subtitr, cover promptlari, biznes strategiyalari va boshqalar). Shuningdek:

- AI chat (streaming)
- Kontent kalendar: oy, hafta va kun ko‘rinishlari; jamoa kalendari
- Trend tahlilchi (Google Trends va YouTube)
- Kutubxona: tarix, g‘oyalar, sevimlilar
- Tarif (Stars), jamoa va statistika
- Admin panel: foydalanuvchilar, tariflar va Stars narxlari, AI so‘rovlar jurnali, to‘lovlar, sozlamalar, broadcast

Har qanday natijani “Chatga yuborish” tugmasi bilan Telegram chatga yuborish mumkin. Subtitrlar `.srt` fayl bo‘lib keladi.

Ilova Telegram’ning o‘z imkoniyatlaridan foydalanadi: Back tugmasi, tebranish (haptic), tasdiqlash oynalari, to‘lov oynasi (openInvoice) va xavfsiz hudud (safe area).

## Texnologiyalar

Next.js 15 va TypeScript, Tailwind, PostgreSQL va Drizzle ORM. AI provayderi tanlanadi: Claude, OpenAI yoki Gemini.

- **Kirish:** Telegram `initData` imzosi serverda HMAC-SHA-256 bilan tekshiriladi, keyin Bearer token beriladi. Parol yo‘q.
- **Bot:** webhook orqali ishlaydi. Maxfiy header tekshiriladi, takroriy update’lar `update_id` bo‘yicha o‘tkazib yuboriladi, javob darhol qaytadi va ish fonda bajariladi.

```
Telegram ──webhook──► /api/telegram/webhook ─┐
Mini App ──initData─► /api/auth/telegram ────┤──► PostgreSQL
                     /api/* (Bearer token) ──┘──► AI provayder, Google Trends, YouTube API
Bot API ◄── xabarlar, invoice’lar, eslatmalar
```

## Ishga tushirish (qadamma-qadam)

Server birinchi marta ishga tushganda quyidagilarni o‘zi bajaradi:
- bazada jadvallarni yaratadi;
- Free, Pro va Business tariflarini qo‘shadi;
- botni Telegram’da sozlaydi: webhook, uch tildagi buyruqlar, tavsif va “AI CONTENT” menyu tugmasi.

Terminalda buyruq yozish shart emas.

Eng kam sozlama: **2 ta kalit** va baza. Qolganlari avtomatik aniqlanadi:

| O‘zgaruvchi | Qayerdan olinadi |
|---|---|
| `APP_URL` | Vercel domeni (`VERCEL_PROJECT_PRODUCTION_URL`) yoki Railway domeni (`RAILWAY_PUBLIC_DOMAIN`) |
| `AUTH_SECRET`, webhook secret | bot tokenidan hosil qilinadi |
| bot username | Telegram `getMe` |
| AI provayder | qaysi kalit kiritilgan bo‘lsa, o‘sha |
| admin | botni birinchi ishga tushirgan odam |

1. **Bot yarating:** @BotFather → `/newbot` → tokenni oling.
2. **AI kaliti oling:** aistudio.google.com → Get API key. Gemini’da bepul tarif bor.
3. **Joylang.** Ikki yo‘l bor.

**A) Bepul: Vercel + Neon**
- Vercel → Add New → Project → GitHub repozitoriyani tanlang → Deploy.
- Loyiha ichida Storage → Create Database → Neon (Free) → loyihaga ulang. `DATABASE_URL` o‘zi qo‘shiladi.
- Settings → Environment Variables bo‘limiga `TELEGRAM_BOT_TOKEN` va `GEMINI_API_KEY` ni kiriting, keyin Deployments → Redeploy.
- Eslatmalar: Vercel’da doimiy fon jarayoni yo‘q. Shuning uchun muddati kelgan eslatmalar kimdir botga yozganda yoki Mini App’ni ochganda, hamda kuniga bir marta cron orqali yuboriladi (09:00, Toshkent vaqti). Har daqiqada yuborish kerak bo‘lsa, `CRON_SECRET` qo‘shing va cron-job.org kabi bepul xizmatda `/api/cron/reminders` manziliga `Authorization: Bearer <CRON_SECRET>` bilan har 5 daqiqada so‘rov sozlang.
- Cheklovlar: bitta so‘rov 300 soniyagacha (Fluid compute) davom etadi va hajmi 4,5 MB bilan cheklangan. Shuning uchun Mini App’da katta audio fayldan subtitr olish ishlamaydi.

**B) Railway (pullik, taxminan $5/oy)**
- New Project → Deploy from GitHub repo. Railway `Dockerfile` ni o‘zi topadi.
- `+ New` → Database → PostgreSQL qo‘shing.
- Ilova xizmatida Settings → Networking → Generate Domain bosing.
- Variables bo‘limiga faqat shularni kiriting:

```
DATABASE_URL=${{Postgres.DATABASE_URL}}
TELEGRAM_BOT_TOKEN=<BotFather bergan token>
GEMINI_API_KEY=<AI Studio bergan kalit>
```

4. **Botni sinang:** loglarda `✓ Telegram bot @... → .../api/telegram/webhook` qatori chiqqach, botga **birinchi bo‘lib o‘zingiz** `/start` yozing. Shunda admin bo‘lasiz. Admin panel Mini App ichida: Profil → Admin panel.
   Adminlar Business tarifini bepul va muddatsiz oladi, oylik AI limiti ularga qo‘llanmaydi. Shunday qilib egasi hamma narsani to‘liq sinab ko‘ra oladi.

Bot faqat manzil yoki token o‘zgarganda qayta sozlanadi. Qo‘lda qayta sozlash kerak bo‘lsa: `npm run bot:setup`.

**Lokal ishlab chiqish:** `.env` ga `DEV_AUTH=true` yozib `npm run dev` ni ishga tushiring. Shunda ilovani oddiy brauzerda Telegramsiz ochish mumkin. Haqiqiy Telegram ichida sinash uchun HTTPS tunnel kerak (masalan, cloudflared yoki ngrok).

## Deploy (VPS + Docker)

```bash
cp .env.example .env      # to‘ldiring, POSTGRES_PASSWORD ni ham qo‘shing
docker compose up -d --build
```

Oldiga Caddy yoki Nginx qo‘yib HTTPS’ni yoqing. Server doimiy ishlaydi, shuning uchun eslatmalar har daqiqada yuboriladi.

## To‘lovlar (Telegram Stars)

Telegram bot va Mini App’larda raqamli xizmatlar Telegram Stars (XTR) orqali sotilishi kerak, shuning uchun to‘lov tizimi Stars’ga qurilgan.

- **Narxlar** Admin → Tariflar bo‘limida ⭐ bilan o‘rnatiladi. Standart qiymatlar: Pro 600 ⭐/oy, Business 2000 ⭐/oy. Ularni o‘zingizga moslang.
- **Oylik to‘lov** Stars obunasi bo‘ladi (30 kun, avtomatik yangilanadi). Yangilanishlar ham qayd qilinadi va tarif muddati uzaytiriladi. Bekor qilish `editUserStarSubscription` orqali ishlaydi.
- **Tekshiruv:** to‘lovdan oldin (pre-checkout) summa, valyuta va foydalanuvchi tekshiriladi. Bir xil to‘lov ikki marta hisoblanmaydi.
- `PAYMENT_PROVIDER=manual` rejimida so‘rovlar Admin → To‘lovlar bo‘limiga tushadi, admin ularni qo‘lda tasdiqlaydi.
- **Payme yoki Click** kerak bo‘lsa (masalan, jismoniy xizmatlar uchun): `src/lib/billing.ts` dagi `PaymentProvider` interfeysini amalga oshiring. BotFather’dan provider token olinadi va valyuta `UZS` bo‘ladi. `successful_payment` ishlovchisi tayyor.

## Tezlik

Javob tezligi uchun qilingan ishlar:

- **AI “o‘ylash” darajasi past.** Gemini 3.x Flash odatda `medium` darajada o‘ylaydi va birinchi so‘zdan oldin bir necha soniya ketadi. Kontent yozish uchun `low` yetarli, shuning uchun shu daraja yuboriladi (2.5 Flash’da o‘ylash o‘chiriladi). `AI_THINKING=minimal|low|medium|high|off` bilan o‘zgartirish mumkin. Model bu sozlamani qabul qilmasa, ilova o‘zi sozlamasiz qayta so‘raydi.
- **Zaxira model.** Gemini band paytlarida asosiy model 503 (“high demand”) qaytarishi mumkin. Shunda so‘rov o‘zi `gemini-3.6-flash`, keyin `gemini-3.5-flash-lite` ga yuboriladi, oxirida asosiy model 1,2 soniyadan so‘ng yana bir marta sinab ko‘riladi. Bepul tarif limitlari har model uchun alohida, shuning uchun bu 429 da ham yordam beradi. Ro‘yxatni `AI_FALLBACK_MODELS="model-a,model-b"` bilan o‘zgartirish yoki `none` bilan o‘chirish mumkin. Qaysi model javob bergani Admin → AI so‘rovlar jurnalida ko‘rinadi.
- **Javob yozilayotganda ko‘rinadi.** Bot `sendMessageDraft` orqali avval “Thinking…” belgisini, keyin matnni yozilish jarayonida ko‘rsatadi; tayyor bo‘lgach oddiy xabar yuboriladi. Telegram buni qo‘llamasa, “yozmoqda…” holatiga o‘tadi. O‘chirish: `TELEGRAM_DRAFTS=off`. Mini App’da ham Markdown natijali vositalar matnni yozilish jarayonida ko‘rsatadi.
- **Ilova sahifalari statik.** Barcha sahifalar (21 ta vosita sahifasi ham) build paytida tayyorlanadi va CDN’dan darhol ochiladi. Kirish so‘rovi profilni ham qaytaradi, `/api/me` ga alohida so‘rov kerak emas.
- **Bazaga kamroq so‘rov.** Bot har xabarda foydalanuvchini bitta so‘rov bilan o‘qiydi va profilni faqat o‘zgarganda yozadi. Mustaqil tekshiruvlar (limit, suhbat, tarix) parallel bajariladi. Tariflar 60 soniya, sozlamalar 60 soniya xotirada saqlanadi.
- **Tez cold start.** Server ishga tushganda bitta so‘rov bilan “hammasi joyida”mi tekshiriladi. Migratsiya, tariflar va bot sozlamasi faqat nimadir o‘zgarganda (yangi migratsiya, domen yoki token) qayta bajariladi.

Neon Free bazasi 5 daqiqa ishlatilmasa uxlab qoladi va birinchi so‘rovda bir oz kechikish bo‘ladi. Buni faqat pullik tarif yoki doim ishlaydigan server (Railway/VPS) to‘liq yo‘qotadi.

## Test

Avtomatik e2e testlar (115 ta tekshiruv) quyidagilarni qamraydi:
- Telegram initData imzosi (soxta, eskirgan yoki o‘zgartirilgan ma’lumot rad etiladi)
- Bot buyruqlari va tugmalari, AI chat, ovozli xabar
- Stars invoice, pre-checkout tekshiruvi, to‘lov, obuna yangilanishi va bekor qilish
- Eslatmalarning Telegram’ga kelishi
- Taklif havolasi orqali jamoaga qo‘shilish va rollar
- Broadcast, bot bloklanganini kuzatish, texnik ishlar rejimi, limitlar

Gemini tezlik sozlamalari `npx tsx --conditions=react-server tests/gemini-speed.ts` bilan (mock ishlab turganda) tekshiriladi.

Vercel sharoiti alohida `tests/vercel-sim.mjs` bilan tekshiriladi: bo‘sh bazada ikki nusxa bir vaqtda ishga tushadi, migratsiya va bot sozlamasi bir marta bajariladi, qayta ishga tushganda bot qayta sozlanmaydi, eslatmalar va cron ishlaydi.

Testlar Telegram Bot API, AI provayderlar, YouTube va Google Trends formatlarini takrorlaydigan lokal mock bilan ishlaydi:

```bash
node tests/mock-server.mjs &
# .env: TELEGRAM_API_BASE=http://127.0.0.1:4010, TELEGRAM_BOT_TOKEN=123456:TEST, TELEGRAM_WEBHOOK_SECRET=hook-secret-123,
#       ADMIN_TELEGRAM_IDS=7000001, OPENAI_API_KEY=test-key, OPENAI_BASE_URL=http://127.0.0.1:4010/v1, AI_MODEL=test-model,
#       YOUTUBE_API_KEY=test-yt-key, YOUTUBE_BASE_URL=http://127.0.0.1:4010/youtube/v3,
#       GOOGLE_TRENDS_RSS_URL=http://127.0.0.1:4010/trends/rss, CRON_SECRET=cron-test-secret, REMINDER_LOOP=off
npm run build && npm start &
npm run test:e2e
```

## Loyiha tuzilmasi

```
src/
  app/(app)/           Mini App sahifalari (bosh sahifa, yaratish, vositalar, chat, kalendar, trendlar, kutubxona, profil, tarif, jamoa, admin)
  app/(public)/        maxfiylik siyosati va foydalanish shartlari
  app/api/telegram/    bot webhook
  app/api/auth/        initData → token
  components/          UI (Mini App shell, vositalar, kalendar, chat, admin)
  lib/telegram/        initData tekshiruvi, Bot API, bot mantiqi, matnlar (uz/ru/en), Markdown → Telegram HTML
  lib/ai/              Claude, OpenAI va Gemini provayderlari, streaming, transkripsiya
  lib/tools/           AI vositalar registri va promptlar
  lib/billing.ts       Stars va manual to‘lov, activatePlan
  db/schema.ts         ma’lumotlar bazasi sxemasi
scripts/               migrate, seed, telegram-setup
tests/                 mock-server.mjs, e2e.ts
```

**Yangi AI vosita qo‘shish:** `lib/tools/meta.ts` ga vositaning maydonlarini, `lib/tools/prompts.ts` ga promptini qo‘shing. Mini App’da u avtomatik paydo bo‘ladi. Botga ham qo‘shish uchun `lib/telegram/bot.ts` dagi `BOT_TOOLS` ro‘yxatiga va menyuga qo‘shing.

## Xavfsizlik

- Bot tokeni va AI kalitlari faqat serverda saqlanadi.
- Har bir kirishda `initData` imzosi va muddati tekshiriladi.
- Webhook maxfiy header bilan himoyalangan.
- Har bir so‘rov Zod bilan tekshiriladi va foydalanuvchi faqat o‘z ma’lumotiga kira oladi.
- AI so‘rovlarida oylik limit va daqiqalik cheklov bor.
- Foydalanuvchi bloklanganda uning sessiyasi darhol bekor qilinadi.

## Cheklovlar

- **Instagram va TikTok** ochiq trend API bermaydi. Ular bo‘yicha trend ko‘rsatilmaydi; raqobatchi tahlili foydalanuvchi kiritgan ma’lumot asosida qilinadi.
- **Rate limiter** xotirada ishlaydi. Bir nechta server nusxasida ishlatilsa, Redis’ga o‘tkazish kerak.
- **Huquqiy matnlar:** maxfiylik siyosati va foydalanish shartlari namunaviy matn. E’lon qilishdan oldin yuristga ko‘rsating.
