import fs from 'fs';
// تحميل .env بدون مكتبات
if (fs.existsSync('.env')) {
  for (const l of fs.readFileSync('.env', 'utf8').split('\n')) {
    const m = l.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}
export default {
  tgToken: process.env.TELEGRAM_TOKEN,
  ownerId: process.env.OWNER_ID || '',
  prefix: process.env.PREFIX || '.',
  credits: 'eldengewan',
  maxSeconds: 15,
};
