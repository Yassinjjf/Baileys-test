import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';
import webpmux from 'node-webpmux';
import config from './config.js';

const tmp = (ext) => path.join(os.tmpdir(), `eg_${crypto.randomBytes(6).toString('hex')}.${ext}`);

export function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
    let err = '';
    p.stderr.on('data', (d) => (err += d));
    p.on('error', () => reject(new Error('ffmpeg مش متسطّب على السيرفر')));
    p.on('close', (c) => (c === 0 ? resolve() : reject(new Error(err.slice(-300)))));
  });
}

// تشغيل عملية ffmpeg على بافر وإرجاع بافر
export async function run(buf, inExt, outExt, makeArgs) {
  const i = tmp(inExt), o = tmp(outExt);
  fs.writeFileSync(i, buf);
  try {
    await ffmpeg(makeArgs(i, o));
    return fs.readFileSync(o);
  } finally {
    fs.rmSync(i, { force: true });
    fs.rmSync(o, { force: true });
  }
}

async function addExif(webp) {
  const img = new webpmux.Image();
  await img.load(webp);
  const json = {
    'sticker-pack-id': crypto.randomBytes(16).toString('hex'),
    'sticker-pack-name': config.credits,
    'sticker-pack-publisher': config.credits,
    emojis: ['🔥'],
  };
  const head = Buffer.from([0x49,0x49,0x2a,0x00,0x08,0x00,0x00,0x00,0x01,0x00,0x41,0x57,0x07,0x00,0x00,0x00,0x00,0x00,0x16,0x00,0x00,0x00]);
  const body = Buffer.from(JSON.stringify(json), 'utf8');
  const exif = Buffer.concat([head, body]);
  exif.writeUIntLE(body.length, 14, 4);
  img.exif = exif;
  return await img.save(null);
}

const VF = 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:-1:-1:color=0x00000000,format=yuva420p';

// صورة/فيديو -> ستيكر (الفيديو بحد أقصى 15 ثانية، وحجم أقل من ~1MB)
export async function toSticker(buf, isVideo) {
  const tries = isVideo ? [[15, 50], [12, 38], [10, 28], [8, 20]] : [[1, 80]];
  let out;
  for (const [fps, q] of tries) {
    out = await run(buf, isVideo ? 'mp4' : 'jpg', 'webp', (i, o) => [
      '-i', i,
      ...(isVideo ? ['-t', String(config.maxSeconds)] : []),
      '-vf', isVideo ? `fps=${fps},${VF}` : VF,
      '-an', '-loop', '0', '-c:v', 'libwebp', '-q:v', String(q),
      '-compression_level', '6', ...(isVideo ? [] : ['-frames:v', '1']), o,
    ]);
    if (out.length < 1000 * 1000) break;
  }
  return addExif(out);
}

// استخراج الصوت (حد أقصى 15 ثانية) كملاحظة صوتية
export const toVoice = (buf) =>
  run(buf, 'mp4', 'ogg', (i, o) => ['-i', i, '-t', String(config.maxSeconds), '-vn', '-c:a', 'libopus', '-b:a', '48k', '-f', 'ogg', o]);

export const toMp3 = (buf) =>
  run(buf, 'mp4', 'mp3', (i, o) => ['-i', i, '-vn', '-c:a', 'libmp3lame', '-q:a', '3', o]);

export const webpToPng = (buf) =>
  run(buf, 'webp', 'png', (i, o) => ['-i', i, '-frames:v', '1', o]);

export const cutVideo = (buf, start, end) =>
  run(buf, 'mp4', 'mp4', (i, o) => ['-ss', String(start), '-to', String(end), '-i', i, '-c:v', 'libx264', '-preset', 'veryfast', '-c:a', 'aac', '-movflags', '+faststart', o]);
