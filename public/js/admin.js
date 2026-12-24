const esc = v => String(v ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const $ = (s) => document.querySelector(s);
const fmt = (n) => '$' + Number(n || 0).toFixed(2);
async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.href = '/login.html'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
async function loadAdmin() {
  const stats = await api('/api/admin/stats');
  $('#statUsers').textContent = stats.users; $('#statDeposits').textContent = fmt(stats.total_deposits); $('#statFees').textContent = fmt(stats.total_fees);
  const users = await api('/api/admin/users');
  const ub = $('#usersBody'); ub.innerHTML = '';
  users.users.forEach(u => { const tr = document.createElement('tr'); tr.innerHTML = `<td>${u.id}</td><td>${esc(u.email)}</td><td>${esc(u.full_name)}</td><td>${fmt(u.balance)}</td><td>${u.role}</td><td>${new Date(u.created_at + 'Z').toLocaleString('id-ID')}</td>`; ub.appendChild(tr); });
  const txs = await api('/api/admin/transactions');
  const tb = $('#txBody'); tb.innerHTML = '';
  txs.transactions.forEach(t => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${t.id}</td><td>${esc(t.email)}</td><td>${t.type}</td><td>${fmt(t.amount)}</td><td>${fmt(t.fee)}</td><td>${t.status}</td><td><select data-tx="${t.id}">${['pending','completed','failed','cancelled'].map(s => `<option ${s===t.status?'selected':''}>${s}</option>`).join('')}</select></td>`;
    tb.appendChild(tr);
  });
  tb.querySelectorAll('select').forEach(sel => sel.addEventListener('change', async () => { await api(`/api/admin/transactions/${sel.dataset.tx}/status`, { method: 'POST', body: { status: sel.value } }); loadAdmin(); }));
}
$('#logoutBtn')?.addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; });
loadAdmin();
