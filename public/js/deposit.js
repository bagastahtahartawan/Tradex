const $ = (s) => document.querySelector(s);
const fmt = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.href = '/login.html'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
async function init() { const d = await api('/api/user/dashboard'); $('#balance').textContent = fmt(d.user.balance); $('#accountId').textContent = '#' + d.account_id.replace(/^TX/, ''); }
document.querySelectorAll('.method-card').forEach(card => card.addEventListener('click', () => {
  document.querySelectorAll('.method-card').forEach(c => c.classList.remove('selected')); card.classList.add('selected');
  $('#methodInput').value = card.dataset.method; $('#methodTitle').textContent = `Deposit via ${card.querySelector('h4').textContent}`;
}));
$('#depositForm')?.addEventListener('submit', async (e) => {
  e.preventDefault(); const msg = $('#msg'); msg.textContent = ''; msg.className = 'form-msg';
  try {
    const fd = new FormData(e.target);
    const data = await api('/api/user/deposit', { method: 'POST', body: { amount: parseFloat(fd.get('amount')), method: fd.get('method') } });
    msg.textContent = `Deposit sukses. Fee ${fmt(data.fee)}, saldo ${fmt(data.balance)}.`; msg.className = 'form-msg ok';
    e.target.reset(); $('#methodInput').value = 'qris'; $('#methodTitle').textContent = 'Deposit via QRIS'; init();
  } catch (err) { msg.textContent = err.message; msg.className = 'form-msg error'; }
});
const refresh = () => { if (!document.hidden) init().catch(() => {}); };
init(); setInterval(refresh, 5000); document.addEventListener('visibilitychange', refresh);
