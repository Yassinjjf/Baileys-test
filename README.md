# eldengewan WhatsApp Bot (Baileys + Node.js + Telegram)

## التشغيل
1. تأكد إن Node.js 18+ و ffmpeg متسطبين.
2. انسخ `.env.example` إلى `.env` وعبّي TELEGRAM_TOKEN و OWNER_ID.
3. `npm install` ثم `npm start`
4. في تلجرام ابعت للبوت: `/pair 201012345678` (رقمك بكود الدولة بدون +)
5. هيجيلك كود → واتساب ← الأجهزة المرتبطة ← ربط برقم الهاتف ← ادخل الكود.

## أوامر تلجرام
/pair  /status  /logout

## أوامر واتساب (بادئة .)
.menu .s .ss .toimg .tomp3 .cut .tiktok .tagall .hidetag .kick .promote .demote .link .ping .credits

## ملاحظة عن ستيكر الصوت
ستيكر واتساب (WebP) مفيهوش مسار صوت. أمر `.ss` بيبعت الستيكر المتحرك
(لحد 15 ث) وبعده الصوت كملاحظة صوتية.
