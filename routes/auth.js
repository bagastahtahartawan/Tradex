const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../db');
const otp = require('../otp');
const router = express.Router();

router.post('/register', async (req, res) => {
  const { email, password, full_name, phone } = req.body || {};
  if (!email || !password || !full_name)
    return res.status(400).json({ error: 'email, password, full_name wajib' });
  if (password.length < 8)
    return res.status(400).json({ error: 'password minimal 8 karakter' });
  const exists = await db.prepare('SELECT id FROM users WHERE email = ?').get(email.toLowerCase());
  if (exists) return res.status(409).json({ error: 'Email sudah terdaftar' });
  const hash = bcrypt.hashSync(password, 10);
  const info = await db.prepare('INSERT INTO users (email, password_hash, full_name, phone) VALUES (?,?,?,?)')
    .run(email.toLowerCase(), hash, full_name, phone || null);
  req.session.userId = info.lastInsertRowid;
  req.session.role = 'user';
  res.json({ ok: true, user: { id: info.lastInsertRowid, email: email.toLowerCase(), full_name, role: 'user', balance: 0 } });
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'email dan password wajib' });
  const user = await db.prepare('SELECT * FROM users WHERE email = ?').get(email.toLowerCase());
  if (!user || !bcrypt.compareSync(password, user.password_hash))
    return res.status(401).json({ error: 'Email atau password salah' });
  req.session.userId = user.id;
  req.session.role = user.role;
  res.json({ ok: true, user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, balance: user.balance } });
});

router.post('/logout', async (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Belum login' });
  const user = await db.prepare('SELECT id, email, full_name, phone, balance, role, created_at FROM users WHERE id = ?')
    .get(req.session.userId);
  if (!user) return res.status(401).json({ error: 'User tidak ditemukan' });
  res.json({ user });
});
module.exports = router;

// endpoint profil & ganti password (tambahan)
router.post('/otp', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Belum login' });
  const user = await db.prepare('SELECT id, email FROM users WHERE id = ?').get(req.session.userId);
  const r = await otp.send(user);
  res.status(r.status).json(r.error ? { error: r.error } : { ok: true });
});
router.post('/profile', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Belum login' });
  const { full_name, phone } = req.body || {};
  if (!full_name) return res.status(400).json({ error: 'full_name wajib' });
  if (!await otp.verify(req.session.userId, req.body.otp)) return res.status(400).json({ error: 'Kode OTP salah atau kedaluwarsa' });
  await db.prepare("UPDATE users SET full_name = ?, phone = ?, updated_at = datetime('now') WHERE id = ?").run(full_name, phone || null, req.session.userId);
  res.json({ ok: true });
});
router.post('/password', async (req, res) => {
  if (!req.session?.userId) return res.status(401).json({ error: 'Belum login' });
  const { old_password, new_password } = req.body || {};
  if (!old_password || !new_password || new_password.length < 8) return res.status(400).json({ error: 'password baru minimal 8 karakter' });
  const user = await db.prepare('SELECT * FROM users WHERE id = ?').get(req.session.userId);
  if (!user || !bcrypt.compareSync(old_password, user.password_hash)) return res.status(400).json({ error: 'Kata sandi lama salah' });
  if (!await otp.verify(req.session.userId, req.body.otp)) return res.status(400).json({ error: 'Kode OTP salah atau kedaluwarsa' });
  const hash = bcrypt.hashSync(new_password, 10);
  await db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(hash, req.session.userId);
  res.json({ ok: true });
});
