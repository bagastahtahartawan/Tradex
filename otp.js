const crypto = require('crypto');
const nodemailer = require('nodemailer');
const db = require('./db');
const hash = (id, code) => crypto.createHash('sha256').update(id + ':' + code).digest('hex');

async function send(user) {
  const { GMAIL_USER, GMAIL_APP_PASSWORD } = process.env;
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) return { status: 503, error: 'Pengiriman email belum dikonfigurasi' };
  const code = String(crypto.randomInt(100000, 1000000));
  const now = Date.now();
  // Satu kode per menit per akun
  const saved = await db.prepare(`INSERT INTO otps (user_id, code_hash, expires, attempts, sent_at) VALUES (?,?,?,0,?)
    ON CONFLICT (user_id) DO UPDATE SET code_hash = EXCLUDED.code_hash, expires = EXCLUDED.expires, attempts = 0, sent_at = EXCLUDED.sent_at
    WHERE otps.sent_at < ?`).run(user.id, hash(user.id, code), now + 5 * 60000, now, now - 60000);
  if (!saved.changes) return { status: 429, error: 'Tunggu 1 menit sebelum meminta kode baru' };
  try {
    await nodemailer.createTransport({ service: 'gmail', auth: { user: GMAIL_USER, pass: GMAIL_APP_PASSWORD } }).sendMail({
      from: `TradeX (demo) <${GMAIL_USER}>`, to: user.email, subject: 'Kode verifikasi TradeX',
      text: `Kode OTP Anda: ${code}\nBerlaku 5 menit. Jangan berikan kode ini kepada siapa pun.\nAbaikan jika Anda tidak memintanya.` });
  } catch (e) {
    console.error(e.message);
    await db.prepare('DELETE FROM otps WHERE user_id = ?').run(user.id);
    return { status: 502, error: 'Email gagal dikirim, coba lagi' };
  }
  return { status: 200 };
}

async function verify(userId, code) {
  const row = await db.prepare('UPDATE otps SET attempts = attempts + 1 WHERE user_id = ? AND expires > ? AND attempts < 5 RETURNING code_hash')
    .get(userId, Date.now());
  if (!row || row.code_hash !== hash(userId, String(code || ''))) return false;
  return (await db.prepare('DELETE FROM otps WHERE user_id = ? AND code_hash = ?').run(userId, row.code_hash)).changes === 1;
}
module.exports = { send, verify };
