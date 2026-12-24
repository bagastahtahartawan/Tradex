const express = require('express');
const db = require('../db');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();
const FEE_PCT = parseFloat(process.env.PLATFORM_FEE_PERCENT || '2');
const USD_IDR = parseFloat(process.env.USD_IDR_RATE || '16000');

router.get('/dashboard', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, email, full_name, balance, role, created_at FROM users WHERE id = ?').get(req.session.userId);
  const txs = db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 30').all(req.session.userId);
  const totals = db.prepare(`SELECT
    COALESCE(SUM(CASE WHEN type='deposit' AND status='completed' THEN amount ELSE 0 END),0) AS total_deposit,
    COALESCE(SUM(CASE WHEN type='withdraw' AND status='completed' THEN amount ELSE 0 END),0) AS total_withdraw,
    COALESCE(SUM(CASE WHEN type='fee' AND status='completed' THEN fee ELSE 0 END),0) AS total_fee
    FROM transactions WHERE user_id = ?`).get(req.session.userId);
  const account_id = 'TX' + String(user.id).padStart(8, '0');
  res.json({ user, transactions: txs, totals, account_id });
});

router.get('/deposit-methods', requireAuth, (req, res) => {
  res.json({ methods: [
    { id: 'qris', name: 'QRIS', komisi: '0%', waktu: 'Segera', batasan: 'deposit pertama min. $10, berikutnya min. 10.000 IDR', mata_uang: 'IDR' },
    { id: 'bank', name: 'Transfer Bank', komisi: '0%', waktu: '1–15 menit', batasan: 'deposit pertama min. $10, berikutnya min. 10.000 IDR', mata_uang: 'IDR, USD' },
    { id: 'va', name: 'Virtual Account', komisi: '0%', waktu: '1–5 menit', batasan: 'deposit pertama min. $10, berikutnya min. 10.000 IDR', mata_uang: 'IDR' },
    { id: 'ewallet', name: 'E-Wallet', komisi: '0%', waktu: 'Segera', batasan: 'deposit pertama min. $10, berikutnya min. 10.000 IDR', mata_uang: 'IDR' }
  ]});
});

router.post('/deposit', requireAuth, (req, res) => {
  const amount = parseFloat(req.body?.amount);
  const method = req.body?.method || 'qris';
  if (!Number.isFinite(amount) || amount < 10 || amount > 100000) return res.status(400).json({ error: 'Jumlah deposit harus US$10 sampai US$100.000' });
  if (!['qris', 'bank', 'va', 'ewallet'].includes(req.body?.method)) return res.status(400).json({ error: 'Metode tidak valid' });
  const fee = +(amount * FEE_PCT / 100).toFixed(2);
  const net = +(amount - fee).toFixed(2);
  const tx = db.transaction(() => {
    const info = db.prepare(`INSERT INTO transactions (user_id, type, amount, fee, status, reference, note)
      VALUES (?, 'deposit', ?, ?, 'pending', ?, ?)`)
      .run(req.session.userId, amount, fee, 'DEP-' + Date.now(), `${method.toUpperCase()} deposit ${amount}, fee ${fee}`);
    // titik sambung webhook TRADING_API_URL: blok UPDATE status completed + balance ini ganti dengan call API lisensi
    db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run('completed', info.lastInsertRowid);
    db.prepare("UPDATE users SET balance = balance + ?, updated_at = datetime('now') WHERE id = ?").run(net, req.session.userId);
    db.prepare(`INSERT INTO transactions (user_id, type, amount, fee, status, reference, note)
      VALUES (?, 'fee', ?, ?, 'completed', ?, ?)`)
      .run(req.session.userId, fee, fee, 'FEE-' + Date.now(), `Fee platform ${FEE_PCT}% dari deposit ${amount}`);
    return info.lastInsertRowid;
  });
  const id = tx();
  const updated = db.prepare('SELECT balance FROM users WHERE id = ?').get(req.session.userId);
  res.json({ ok: true, transaction_id: id, balance: updated.balance, fee, net });
});

router.post('/withdraw-quote', requireAuth, (req, res) => {
  const amount = parseFloat(req.body?.amount);
  if (!amount || amount <= 0) return res.status(400).json({ error: 'amount tidak valid' });
  res.json({ amount_usd: amount, amount_idr: +(amount * USD_IDR).toFixed(2), rate: USD_IDR });
});

router.post('/withdraw', requireAuth, (req, res) => {
  const amount = parseFloat(req.body?.amount);
  const bank = req.body?.bank;
  if (!amount || amount <= 0) return res.status(400).json({ error: 'amount tidak valid' });
  if (!bank) return res.status(400).json({ error: 'rekening bank wajib' });
  const user = db.prepare('SELECT balance FROM users WHERE id = ?').get(req.session.userId);
  if (user.balance < amount) return res.status(400).json({ error: 'Saldo tidak cukup' });
  const tx = db.transaction(() => {
    db.prepare("UPDATE users SET balance = balance - ?, updated_at = datetime('now') WHERE id = ?").run(amount, req.session.userId);
    const info = db.prepare(`INSERT INTO transactions (user_id, type, amount, status, reference, note)
      VALUES (?, 'withdraw', ?, 'pending', ?, ?)`)
      .run(req.session.userId, amount, 'WD-' + Date.now(), `${bank} withdraw ${amount}`);
    return info.lastInsertRowid;
  });
  res.json({ ok: true, transaction_id: tx() });
});

router.get('/transactions', requireAuth, (req, res) => {
  res.json({ transactions: db.prepare('SELECT * FROM transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 100').all(req.session.userId) });
});
module.exports = router;

// posisi: sambung ke TRADING_API_URL/positions; sementara balikin kosong biar halaman jalan
router.get('/positions', requireAuth, (req, res) => {
  res.json({ open: [], history: [] });
});
