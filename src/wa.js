import makeWASocket, {
  useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, Browsers,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import fs from 'fs';
import config from './config.js';
import { commands, resolve } from './commands.js';

const SESSION = './session';
const logger = pino({ level: 'silent' });
let sock = null;
let hooks = { onCode() {}, onState() {} };
let connected = false;

export const isConnected = () => connected;
export const hasSession = () => fs.existsSync(SESSION + '/creds.json');

const textOf = (m) => {
  const x = m?.ephemeralMessage?.message || m;
  return x?.conversation || x?.extendedTextMessage?.text || x?.imageMessage?.caption || x?.videoMessage?.caption || '';
};

export async function startWA({ phone, onCode, onState } = {}) {
  if (onCode) hooks.onCode = onCode;
  if (onState) hooks.onState = onState;

  const { state, saveCreds } = await useMultiFileAuthState(SESSION);
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({
    version, auth: state, logger,
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    markOnlineOnConnect: false,
  });
  const me = sock;

  if (!me.authState.creds.registered && phone) {
    setTimeout(async () => {
      try { hooks.onCode(await me.requestPairingCode(phone)); }
      catch (e) { hooks.onState('❌ فشل طلب كود الربط: ' + e.message); }
    }, 3000);
  }

  me.ev.on('creds.update', saveCreds);

  me.ev.on('connection.update', ({ connection, lastDisconnect }) => {
    if (connection === 'open') { connected = true; hooks.onState('✅ واتساب اتربط والبوت شغال!'); }
    if (connection === 'close') {
      connected = false;
      const code = lastDisconnect?.error?.output?.statusCode;
      if (code === DisconnectReason.loggedOut) {
        fs.rmSync(SESSION, { recursive: true, force: true });
        hooks.onState('⚠️ الجلسة اتفصلت من الواتساب. ابعت /pair تاني.');
      } else {
        setTimeout(() => startWA({ phone: null }), 2000); // إعادة اتصال تلقائي
      }
    }
  });

  me.ev.on('messages.upsert', async ({ messages, type }) => {
    if (type !== 'notify') return;
    for (const msg of messages) {
      try {
        if (!msg.message || msg.key.remoteJid === 'status@broadcast') continue;
        const text = textOf(msg.message).trim();
        if (!text.startsWith(config.prefix)) continue;
        const [raw, ...args] = text.slice(config.prefix.length).split(/\s+/);
        const name = resolve(raw.toLowerCase());
        if (!name) continue;

        const jid = msg.key.remoteJid;
        const ctx = {
          sock: me, msg, jid, args, text,
          isGroup: jid.endsWith('@g.us'),
          sender: msg.key.participant || jid,
          reply: (t) => me.sendMessage(jid, { text: t }, { quoted: msg }),
        };
        try { await commands[name].run(ctx); }
        catch (e) { console.error(name, e); await ctx.reply('❌ حصل خطأ: ' + String(e.message).slice(0, 150)); }
      } catch (e) { console.error(e); }
    }
  });
}

export async function stopWA() {
  try { await sock?.logout(); } catch {}
  sock = null; connected = false;
  fs.rmSync(SESSION, { recursive: true, force: true });
}
