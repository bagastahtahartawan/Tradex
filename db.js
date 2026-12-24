require('dotenv').config();
const { AsyncLocalStorage } = require('async_hooks');
const { Pool, types } = require('pg');
types.setTypeParser(20, Number); // COUNT(*) jadi angka
const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
if (!url) throw new Error('DATABASE_URL belum diisi');
const pool = new Pool({ connectionString: url, max: 3 });
pool.on('error', e => console.error(e.message));
const NOW = "to_char(now() at time zone 'utc','YYYY-MM-DD HH24:MI:SS')";
const ready = () => (ready.p ||= pool.query(`SELECT pg_advisory_xact_lock(7001);
CREATE TABLE IF NOT EXISTS users (id SERIAL PRIMARY KEY, email TEXT UNIQUE NOT NULL, password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL, phone TEXT, balance DOUBLE PRECISION NOT NULL DEFAULT 0, role TEXT NOT NULL DEFAULT 'user',
  created_at TEXT NOT NULL DEFAULT ${NOW}, updated_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS transactions (id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK(type IN ('deposit','withdraw','fee','trade','adjustment')), amount DOUBLE PRECISION NOT NULL,
  fee DOUBLE PRECISION NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','completed','failed','cancelled')),
  reference TEXT, note TEXT, created_at TEXT NOT NULL DEFAULT ${NOW});
CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY, sess TEXT NOT NULL, expired BIGINT NOT NULL);
CREATE TABLE IF NOT EXISTS otps (user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL, expires BIGINT NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, sent_at BIGINT NOT NULL);
CREATE INDEX IF NOT EXISTS idx_tx_user ON transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_tx_created ON transactions(created_at);`).catch(e => { ready.p = null; throw e; }));
const tx = new AsyncLocalStorage();
async function query(sql, args) {
  await ready();
  let n = 0;
  const text = sql.replace(/datetime\('now'\)/g, NOW).replace(/\?/g, () => '$' + ++n);
  return (tx.getStore() || pool).query(text, args);
}
module.exports = {
  prepare: sql => ({
    get: async (...a) => (await query(sql, a)).rows[0],
    all: async (...a) => (await query(sql, a)).rows,
    run: async (...a) => {
      const r = await query(/^\s*INSERT INTO (users|transactions)\b/i.test(sql) ? sql + ' RETURNING id' : sql, a);
      return { changes: r.rowCount, lastInsertRowid: r.rows[0]?.id };
    }
  }),
  transaction: fn => async () => {
    await ready();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const out = await tx.run(client, fn);
      await client.query('COMMIT');
      return out;
    } catch (e) { await client.query('ROLLBACK'); throw e; }
    finally { client.release(); }
  }
};
