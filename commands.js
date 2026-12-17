import { downloadMediaMessage } from '@whiskeysockets/baileys';
import pino from 'pino';
import config from './config.js';
import * as media from './media.js';

const logger = pino({ level: 'silent' });
const P = config.prefix;

const unwrap = (m) =>
  m?.ephemeralMessage?.message || m?.viewOnceMessage?.message || m?.viewOnceMessageV2?.message || m?.documentWithCaptionMessage?.message || m;

const TYPES = ['imageMessage', 'videoMessage', 'audioMessage', 'stickerMessage'];

function pickMedia(msg) {
  const m = unwrap(msg.message);
  for (const t of TYPES) if (m?.[t]) return { type: t, msg };
  const info = m?.extendedTextMessage?.contextInfo || m?.imageMessage?.contextInfo || m?.videoMessage?.contextInfo;
  const q = unwrap(info?.quotedMessage);
  for (const t of TYPES)
    if (q?.[t])
      return { type: t, msg: { key: { remoteJid: msg.key.remoteJid, id: info.stanzaId, participant: info.participant }, message: q } };
  return null;
}

async function needMedia(ctx, allowed) {
  const found = pickMedia(ctx.msg);
  if (!found || !allowed.includes(found.type)) {
    await ctx.reply(`ابعت أو رد على ${allowed.map((t) => t.replace('Message', '')).join(' / ')} مع الأمر.`);
    return null;
  }
  const buf = await downloadMediaMessage(found.msg, 'buffer', {}, { logger, reuploadRequest: ctx.sock.updateMediaMessage });
  return { buf, type: found.type };
}

async function groupGuard(ctx, needAdmin = true) {
  if (!ctx.isGroup) { await ctx.reply('الأمر ده للجروبات بس.'); return null; }
  const meta = await ctx.sock.groupMetadata(ctx.jid);
  const admins = meta.participants.filter((p) => p.admin).map((p) => p.id);
  if (needAdmin && !admins.includes(ctx.sender) && !ctx.msg.key.fromMe) { await ctx.reply('للأدمن بس.'); return null; }
  return meta;
}

const mentioned = (ctx) =>
  unwrap(ctx.msg.message)?.extendedTextMessage?.contextInfo?.mentionedJid ||
  (unwrap(ctx.msg.message)?.extendedTextMessage?.contextInfo?.participant ? [unwrap(ctx.msg.message).extendedTextMessage.contextInfo.participant] : []);

export const commands = {
  // ───── ستيكرات ─────
  s: {
    cat: '🎨 ستيكرات', desc: 'صورة/فيديو → ستيكر (فيديو لحد 15 ث)', aliases: ['sticker', 'ستيكر'],
    async run(ctx) {
      const m = await needMedia(ctx, ['imageMessage', 'videoMessage']);
      if (!m) return;
      const webp = await media.toSticker(m.buf, m.type === 'videoMessage');
      await ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
    },
  },
  ss: {
    cat: '🎨 ستيكرات', desc: 'ستيكر + صوته (لحد 15 ث) من فيديو', aliases: ['soundsticker', 'ستيكر_صوت'],
    async run(ctx) {
      const m = await needMedia(ctx, ['videoMessage']);
      if (!m) return;
      await ctx.reply('⏳ بجهز الستيكر والصوت...');
      const [webp, voice] = await Promise.all([media.toSticker(m.buf, true), media.toVoice(m.buf).catch(() => null)]);
      await ctx.sock.sendMessage(ctx.jid, { sticker: webp }, { quoted: ctx.msg });
      if (voice) await ctx.sock.sendMessage(ctx.jid, { audio: voice, mimetype: 'audio/ogg; codecs=opus', ptt: true }, { quoted: ctx.msg });
    },
  },
  toimg: {
    cat: '🎨 ستيكرات', desc: 'ستيكر → صورة',
    async run(ctx) {
      const m = await needMedia(ctx, ['stickerMessage']);
      if (!m) return;
      await ctx.sock.sendMessage(ctx.jid, { image: await media.webpToPng(m.buf) }, { quoted: ctx.msg });
    },
  },

  // ───── ميديا ─────
  tomp3: {
    cat: '🎬 ميديا', desc: 'فيديو/صوت → MP3',
    async run(ctx) {
      const m = await needMedia(ctx, ['videoMessage', 'audioMessage']);
      if (!m) return;
      await ctx.sock.sendMessage(ctx.jid, { audio: await media.toMp3(m.buf), mimetype: 'audio/mpeg' }, { quoted: ctx.msg });
    },
  },
  cut: {
    cat: '🎬 ميديا', desc: `قص فيديو: ${P}cut 5 20 (ثواني)`,
    async run(ctx) {
      const [a, b] = ctx.args.map(Number);
      if (!(b > a) || a < 0) return ctx.reply(`الاستخدام: ${P}cut 5 20 (رد على فيديو)`);
      const m = await needMedia(ctx, ['videoMessage']);
      if (!m) return;
      await ctx.sock.sendMessage(ctx.jid, { video: await media.cutVideo(m.buf, a, b) }, { quoted: ctx.msg });
    },
  },
  tiktok: {
    cat: '🎬 ميديا', desc: 'تحميل فيديو تيك توك بدون علامة', aliases: ['tt'],
    async run(ctx) {
      const url = ctx.args[0];
      if (!url) return ctx.reply(`الاستخدام: ${P}tiktok <الرابط>`);
      const r = await fetch('https://www.tikwm.com/api/?url=' + encodeURIComponent(url)).then((x) => x.json());
      if (!r?.data?.play) return ctx.reply('معرفتش أحمّل الفيديو، جرّب رابط تاني.');
      await ctx.sock.sendMessage(ctx.jid, { video: { url: r.data.play }, caption: r.data.title || '' }, { quoted: ctx.msg });
    },
  },

  // ───── جروبات ─────
  tagall: {
    cat: '👥 جروبات', desc: 'منشن للكل (أدمن)',
    async run(ctx) {
      const meta = await groupGuard(ctx); if (!meta) return;
      const ids = meta.participants.map((p) => p.id);
      const text = (ctx.args.join(' ') || 'تنبيه للجميع 📢') + '\n\n' + ids.map((i) => '@' + i.split('@')[0]).join(' ');
      await ctx.sock.sendMessage(ctx.jid, { text, mentions: ids });
    },
  },
  hidetag: {
    cat: '👥 جروبات', desc: 'منشن مخفي (أدمن)',
    async run(ctx) {
      const meta = await groupGuard(ctx); if (!meta) return;
      await ctx.sock.sendMessage(ctx.jid, { text: ctx.args.join(' ') || '📢', mentions: meta.participants.map((p) => p.id) });
    },
  },
  kick: {
    cat: '👥 جروبات', desc: 'طرد عضو (منشن/رد)',
    async run(ctx) {
      if (!(await groupGuard(ctx))) return;
      const t = mentioned(ctx); if (!t.length) return ctx.reply('منشن العضو أو رد على رسالته.');
      await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'remove');
    },
  },
  promote: {
    cat: '👥 جروبات', desc: 'ترقية لأدمن',
    async run(ctx) {
      if (!(await groupGuard(ctx))) return;
      const t = mentioned(ctx); if (!t.length) return ctx.reply('منشن العضو أو رد على رسالته.');
      await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'promote');
    },
  },
  demote: {
    cat: '👥 جروبات', desc: 'سحب الأدمن',
    async run(ctx) {
      if (!(await groupGuard(ctx))) return;
      const t = mentioned(ctx); if (!t.length) return ctx.reply('منشن العضو أو رد على رسالته.');
      await ctx.sock.groupParticipantsUpdate(ctx.jid, t, 'demote');
    },
  },
  link: {
    cat: '👥 جروبات', desc: 'رابط الجروب',
    async run(ctx) {
      if (!(await groupGuard(ctx))) return;
      await ctx.reply('https://chat.whatsapp.com/' + (await ctx.sock.groupInviteCode(ctx.jid)));
    },
  },

  // ───── عام ─────
  ping: {
    cat: '⚙️ عام', desc: 'سرعة البوت',
    async run(ctx) { const t = Date.now(); await ctx.reply('🏓 pong ' + (Date.now() - t) + 'ms'); },
  },
  credits: {
    cat: '⚙️ عام', desc: 'حقوق البوت',
    async run(ctx) { await ctx.reply(`🤖 البوت من تطوير: *${config.credits}*`); },
  },
  menu: {
    cat: '⚙️ عام', desc: 'قائمة الأوامر', aliases: ['help', 'اوامر'],
    async run(ctx) {
      const groups = {};
      for (const [n, c] of Object.entries(commands)) (groups[c.cat] ||= []).push(`  ${P}${n} — ${c.desc}`);
      const body = Object.entries(groups).map(([k, v]) => `*${k}*\n${v.join('\n')}`).join('\n\n');
      await ctx.reply(`╭━━━ 🤖 *${config.credits} BOT* ━━━╮\n\n${body}\n\n╰━━━ by ${config.credits} ━━━╯`);
    },
  },
};

const alias = {};
for (const [n, c] of Object.entries(commands)) for (const a of c.aliases || []) alias[a] = n;
export const resolve = (name) => (commands[name] ? name : alias[name]);
