const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, Browsers } = require('@whiskeysockets/baileys');
const P = require('pino');
const fs = require('fs');

// ================= الإعدادات =================
const PHONE_NUMBER = '2010xxxxxxxx'; // ⚠️ اكتب رقمك هنا بالصيغة الدولية بدون + أو أصفار (مثال لمصر: 201012345678)
const CHANNEL_JID = '120363425458769503@newsletter';
const CHANNEL_NAME = 'Eldengewan Stickers';
const STICKER_PATH = './sticker.webp';
// =============================================

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth_info_baileys');
    
    const sock = makeWASocket({
        auth: state,
        printQRInTerminal: false, // تم تعطيل طباعة QR
        logger: P({ level: 'silent' }),
        browser: Browsers.ubuntu('Chrome'), // مطلوب لعمل كود الربط بشكل سليم
    });

    // طلب كود الربط إذا لم يكن الحساب مسجلاً من قبل
    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(PHONE_NUMBER);
                console.log('\n====================================');
                console.log('🔑 كود الربط الخاص بك هو:', code);
                console.log('====================================\n');
            } catch (err) {
                console.error('❌ حدث خطأ أثناء طلب كود الربط:', err);
            }
        }, 3000);
    }

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;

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
