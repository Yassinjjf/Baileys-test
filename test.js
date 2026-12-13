const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const P = require('pino');
const fs = require('fs');

// ================= الإعدادات =================
const CHANNEL_JID = '120363425458769503@newsletter'; // جرب الـ ID ده، أو غيره بـ ID قناتك
const CHANNEL_NAME = 'Eldengewan Stickers';
const STICKER_PATH = './sticker.webp'; // حط ملف ستيكر هنا (webp) عشان يتستخدم
// =============================================

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');

    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: true,
        logger: P({ level: 'silent' }),
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
            console.log('\n📱 امسح الـ QR ده من واتساب (الإعدادات > الأجهزة المرتبطة):\n');
            qrcode.generate(qr, { small: true });
        }

        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            if (shouldReconnect) {
                console.log('🔄 إعادة الاتصال...');
                startBot();
            } else {
                console.log('🚪 تم تسجيل الخروج.');
            }
        } else if (connection === 'open') {
            console.log('✅ متصل بنجاح!');
        }
    });

    sock.ev.on('messages.upsert', async (m) => {
        const msg = m.messages[0];
        if (!msg.message || msg.key.fromMe) return;

        const text = msg.message.conversation || msg.message.extendedTextMessage?.text;
        const jid = msg.key.remoteJid;

        // 1) أمر: "تجربة" -> يبعت رسالة نصية موثقة من القناة
        if (text === 'تجربة') {
            console.log('📤 إرسال رسالة نصية موثقة...');
            await sock.sendMessage(jid, {
                text: '🎐 رسالة نصية موثقة من القناة',
                contextInfo: {
                    forwardingScore: 999,
                    isForwarded: true,
                    forwardedNewsletterMessageInfo: {
                        newsletterJid: CHANNEL_JID,
                        newsletterName: CHANNEL_NAME,
                        serverMessageId: 1,
                    },
                },
            });
        }

        // 2) أمر: "ستيكر" -> يبعت ستيكر موثق من القناة
        if (text === 'ستيكر') {
            if (!fs.existsSync(STICKER_PATH)) {
                await sock.sendMessage(jid, { text: `❌ مفيش ملف ستيكر في المسار: ${STICKER_PATH}` });
                return;
            }

            console.log('📤 إرسال ستيكر موثق...');
            const stickerBuffer = fs.readFileSync(STICKER_PATH);

            await sock.sendMessage(jid, {
                sticker: stickerBuffer,
                contextInfo: {
                    forwardingScore: 999,
                    isForwarded: true,
                    forwardedNewsletterMessageInfo: {
                        newsletterJid: CHANNEL_JID,
                        newsletterName: CHANNEL_NAME,
                        serverMessageId: 1,
                    },
                },
            });
        }
    });
}

startBot();
