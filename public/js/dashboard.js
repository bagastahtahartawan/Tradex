const $ = (s) => document.querySelector(s);
const fmt = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.href = '/login.html'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
async function load() {
  const d = await api('/api/user/dashboard');
  const bal = d.user.balance;
  $('#balance').textContent = fmt(bal);
  $('#balance2').textContent = fmt(bal);
  $('#statEquity').textContent = fmt(bal);
  $('#statFree').textContent = fmt(bal);
  $('#statOpen').textContent = '0';
  $('#fullName').textContent = d.user.full_name;
  $('#email').textContent = d.user.email;
  $('#phone').textContent = d.user.phone || '-';
  $('#joinedAt').textContent = d.user.created_at ? new Date(d.user.created_at + 'Z').toLocaleDateString('id-ID') : '-';
  $('#totalDeposit').textContent = fmt(d.totals.total_deposit);
  $('#totalFee').textContent = fmt(d.totals.total_fee);
  const acc = d.account_id.replace(/^TX/, '');
  $('#accountId').textContent = '#' + acc;
  $('#mt5Login').textContent = acc;
  $('#modalLogin').textContent = acc;

  const body = $('#txBody'); body.innerHTML = '';
  d.transactions.forEach(tx => {
    const tr = document.createElement('tr');
    tr.innerHTML = `<td>${new Date(tx.created_at + 'Z').toLocaleString('id-ID')}</td><td>${tx.type}</td><td>${fmt(tx.amount)}</td><td>${fmt(tx.fee)}</td><td>${tx.status}</td><td>${tx.note || '-'}</td>`;
    body.appendChild(tr);
  });
}
document.querySelectorAll('.tab[data-tab]').forEach(tab => tab.addEventListener('click', () => {
  document.querySelectorAll('.tab[data-tab]').forEach(t => t.classList.remove('active')); tab.classList.add('active');
  document.querySelectorAll('.tab-panel').forEach(p => p.classList.add('hidden')); $('#tab-' + tab.dataset.tab).classList.remove('hidden');
}));
document.querySelectorAll('.copy-btn').forEach(btn => btn.addEventListener('click', () => {
  const el = document.getElementById(btn.dataset.copy); if (!el) return;
  navigator.clipboard?.writeText(el.textContent.replace(/^#/, ''));
  btn.textContent = '✓'; setTimeout(() => btn.textContent = '⧉', 1200);
}));
const modal = $('#platformModal');
$('#openPlatform')?.addEventListener('click', () => modal.classList.remove('hidden'));
$('#closeModal')?.addEventListener('click', () => modal.classList.add('hidden'));
modal?.addEventListener('click', (e) => { if (e.target === modal) modal.classList.add('hidden'); });
$('#tabMT5')?.addEventListener('click', () => { $('#tabMT5').classList.add('active'); $('#tabTradex').classList.remove('active'); $('#panelMT5').classList.remove('hidden'); $('#panelTradex').classList.add('hidden'); });
$('#tabTradex')?.addEventListener('click', () => { $('#tabTradex').classList.add('active'); $('#tabMT5').classList.remove('active'); $('#panelTradex').classList.remove('hidden'); $('#panelMT5').classList.add('hidden'); });
$('#promoTab1')?.addEventListener('click', () => { $('#promoTab1').classList.add('active'); $('#promoTab2').classList.remove('active'); $('#promoPanel1').classList.remove('hidden'); $('#promoPanel2').classList.add('hidden'); });
$('#promoTab2')?.addEventListener('click', () => { $('#promoTab2').classList.add('active'); $('#promoTab1').classList.remove('active'); $('#promoPanel2').classList.remove('hidden'); $('#promoPanel1').classList.add('hidden'); });
$('#logoutBtn')?.addEventListener('click', async () => { await api('/api/auth/logout', { method: 'POST' }); location.href = '/'; });
load().catch(err => {
  if (err.message === 'unauthorized') return;
  document.querySelector('main').insertAdjacentHTML('afterbegin', '<p class="form-msg error" role="alert">Data tidak bisa dimuat. Muat ulang halaman sebentar lagi.</p>');
});

const refresh = () => { if (!document.hidden) load().catch(() => {}); };
setInterval(refresh, 5000); document.addEventListener('visibilitychange', refresh);
