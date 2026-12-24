const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const router = express.Router();

router.get('/stats', requireAdmin, (req, res) => {
  const users = db.prepare('SELECT COUNT(*) AS c FROM users').get().c;
  const deposits = db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE type='deposit' AND status='completed'").get().s;
  const fees = db.prepare("SELECT COALESCE(SUM(fee),0) AS s FROM transactions WHERE type='fee' AND status='completed'").get().s;
  const txCount = db.prepare('SELECT COUNT(*) AS c FROM transactions').get().c;
  res.json({ users, total_deposits: deposits, total_fees: fees, transactions: txCount });
});

router.get('/users', requireAdmin, (req, res) => {
  const users = db.prepare('SELECT id, email, full_name, phone, balance, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json({ users });
});

router.post('/users/:id/balance', requireAdmin, (req, res) => {
  const amount = parseFloat(req.body?.amount);
  const note = req.body?.note || 'adjustment admin';
  if (!amount) return res.status(400).json({ error: 'amount wajib' });
  const user = db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'user tidak ditemukan' });
  db.transaction(() => {
    db.prepare("UPDATE users SET balance = balance + ?, updated_at = datetime('now') WHERE id = ?").run(amount, req.params.id);
    db.prepare(`INSERT INTO transactions (user_id, type, amount, status, reference, note)
      VALUES (?, 'adjustment', ?, 'completed', ?, ?)`).run(req.params.id, amount, 'ADJ-' + Date.now(), note);
  })();
  res.json({ ok: true });
});

router.get('/transactions', requireAdmin, (req, res) => {
  const txs = db.prepare(`SELECT t.*, u.email, u.full_name FROM transactions t
    JOIN users u ON u.id = t.user_id ORDER BY t.created_at DESC LIMIT 200`).all();
  res.json({ transactions: txs });
});

router.post('/transactions/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  if (!['pending','completed','failed','cancelled'].includes(status))
    return res.status(400).json({ error: 'status tidak valid' });
  const tx = db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id);
  if (!tx) return res.status(404).json({ error: 'transaksi tidak ditemukan' });
  if (tx.type === 'withdraw' && (status === 'failed' || status === 'cancelled') && tx.status === 'pending') {
    db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.user_id);
  }
  db.prepare('UPDATE transactions SET status = ? WHERE id = ?').run(status, req.params.id);
  res.json({ ok: true });
});
module.exports = router;
