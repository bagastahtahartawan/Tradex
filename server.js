require('dotenv').config();
require('express-async-errors');
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const crypto = require('crypto');
const db = require('./db');

const app = express();
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(rateLimit({ windowMs: 15 * 60 * 1000, max: 300 }));

class SqliteStore extends session.Store {
  get(sid, cb) {
    db.prepare('SELECT sess FROM sessions WHERE sid = ? AND expired > ?').get(sid, Date.now())
      .then(r => cb(null, r ? JSON.parse(r.sess) : null), cb);
  }
  set(sid, sess, cb) {
    const expired = Date.now() + (sess.cookie?.maxAge || 86400000);
    db.prepare('INSERT INTO sessions (sid, sess, expired) VALUES (?,?,?) ON CONFLICT (sid) DO UPDATE SET sess = EXCLUDED.sess, expired = EXCLUDED.expired')
      .run(sid, JSON.stringify(sess), expired).then(() => cb(null), cb);
  }
  destroy(sid, cb) {
    db.prepare('DELETE FROM sessions WHERE sid = ?').run(sid).then(() => cb(null), cb);
  }
}

app.use(session({
  store: new SqliteStore(),
  secret: process.env.SESSION_SECRET || crypto.createHash('sha256').update('sesi:' + (process.env.DATABASE_URL || process.env.POSTGRES_URL)).digest('hex'),
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 86400000 }
}));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/user', require('./routes/user'));
app.use('/api/admin', require('./routes/admin'));
app.use(express.static(path.join(__dirname, 'public')));
app.get('*', (req, res) => {
  if (req.path.startsWith('/api')) return res.status(404).json({ error: 'not found' });
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, req, res, next) => {
  console.error(err);
  if (err.code === '23505') return res.status(409).json({ error: 'Email sudah terdaftar' });
  res.status(err.status || 500).json({ error: err.status ? err.message : 'Terjadi kesalahan server' });
});

const PORT = process.env.PORT || 3000;
if (require.main === module) app.listen(PORT, () => console.log(`Tradex jalan di http://localhost:${PORT}`));
module.exports = app;
