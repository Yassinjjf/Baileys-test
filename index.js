import TelegramBot from 'node-telegram-bot-api';
import config from './config.js';
import { startWA, stopWA, isConnected, hasSession } from './wa.js';

if (!config.tgToken) { console.error('حط TELEGRAM_TOKEN في ملف .env'); process.exit(1); }

const bot = new TelegramBot(config.tgToken, { polling: true });
const ok = (m) => !config.ownerId || String(m.from.id) === String(config.ownerId);
const hooksFor = (chatId) => ({
  onCode: (c) => bot.sendMessage(chatId,
    `🔑 كود الربط:\n\n<code>${c}</code>\n\nافتح واتساب ← الأجهزة المرتبطة ← ربط جهاز ← الربط برقم الهاتف، وادخل الكود.`, { parse_mode: 'HTML' }),
  onState: (t) => bot.sendMessage(chatId, t),
});

bot.onText(/^\/start/, (m) => ok(m) && bot.sendMessage(m.chat.id,
  `أهلاً 👋 أنا لوحة تحكم بوت واتساب (by ${config.credits})\n\n/pair 201xxxxxxxxx — اربط الواتس بكود\n/status — حالة الاتصال\n/logout — فصل الواتس`));

bot.onText(/^\/pair\s+\+?(\d{8,15})/, async (m, x) => {
  if (!ok(m)) return;
  if (isConnected()) return bot.sendMessage(m.chat.id, 'الواتس مربوط بالفعل. استخدم /logout الأول.');
  bot.sendMessage(m.chat.id, '⏳ جاري طلب كود الربط...');
  await startWA({ phone: x[1], ...hooksFor(m.chat.id) });
});
bot.onText(/^\/pair\s*$/, (m) => ok(m) && bot.sendMessage(m.chat.id, 'اكتب الرقم بكود الدولة بدون +\nمثال: /pair 201012345678'));

bot.onText(/^\/status/, (m) => ok(m) && bot.sendMessage(m.chat.id, isConnected() ? '🟢 شغال ومربوط' : '🔴 مش مربوط'));
bot.onText(/^\/logout/, async (m) => { if (!ok(m)) return; await stopWA(); bot.sendMessage(m.chat.id, '👋 اتفصل الواتس وامتسحت الجلسة.'); });

// تشغيل تلقائي لو فيه جلسة محفوظة
if (hasSession() && config.ownerId) startWA({ phone: null, ...hooksFor(config.ownerId) });
console.log('Telegram control bot is running.');
