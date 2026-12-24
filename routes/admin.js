const express = require('express');
const db = require('../db');
const { requireAdmin } = require('../middleware/auth');
const router = express.Router();

router.get('/stats', requireAdmin, async (req, res) => {
  const users = (await db.prepare('SELECT COUNT(*) AS c FROM users').get()).c;
  const deposits = (await db.prepare("SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE type='deposit' AND status='completed'").get()).s;
  const fees = (await db.prepare("SELECT COALESCE(SUM(fee),0) AS s FROM transactions WHERE type='fee' AND status='completed'").get()).s;
  const txCount = (await db.prepare('SELECT COUNT(*) AS c FROM transactions').get()).c;
  res.json({ users, total_deposits: deposits, total_fees: fees, transactions: txCount });
});

router.get('/users', requireAdmin, async (req, res) => {
  const users = await db.prepare('SELECT id, email, full_name, phone, balance, role, created_at FROM users ORDER BY created_at DESC').all();
  res.json({ users });
});

router.post('/users/:id/balance', requireAdmin, async (req, res) => {
  const amount = parseFloat(req.body?.amount);
  const note = req.body?.note || 'adjustment admin';
  if (!amount) return res.status(400).json({ error: 'amount wajib' });
  const user = await db.prepare('SELECT id FROM users WHERE id = ?').get(req.params.id);
  if (!user) return res.status(404).json({ error: 'user tidak ditemukan' });
  await db.transaction(async () => {
    await db.prepare("UPDATE users SET balance = balance + ?, updated_at = datetime('now') WHERE id = ?").run(amount, req.params.id);
    await db.prepare(`INSERT INTO transactions (user_id, type, amount, status, reference, note)
      VALUES (?, 'adjustment', ?, 'completed', ?, ?)`).run(req.params.id, amount, 'ADJ-' + Date.now(), note);
  })();
  res.json({ ok: true });
});

router.get('/transactions', requireAdmin, async (req, res) => {
  const txs = await db.prepare(`SELECT t.*, u.email, u.full_name FROM transactions t
    JOIN users u ON u.id = t.user_id ORDER BY t.created_at DESC LIMIT 200`).all();
  res.json({ transactions: txs });
});

router.post('/transactions/:id/status', requireAdmin, async (req, res) => {
  const { status } = req.body || {};
  if (!['pending','completed','failed','cancelled'].includes(status))
    return res.status(400).json({ error: 'status tidak valid' });
  const tx = await db.prepare('SELECT * FROM transactions WHERE id = ?').get(req.params.id);
  if (!tx) return res.status(404).json({ error: 'transaksi tidak ditemukan' });
  await db.transaction(async () => {
    const changed = await db.prepare('UPDATE transactions SET status = ? WHERE id = ? AND status = ?').run(status, tx.id, tx.status);
    if (changed.changes && tx.type === 'withdraw' && (status === 'failed' || status === 'cancelled') && tx.status === 'pending') {
      await db.prepare('UPDATE users SET balance = balance + ? WHERE id = ?').run(tx.amount, tx.user_id);
    }
  })();
  res.json({ ok: true });
});
module.exports = router;
