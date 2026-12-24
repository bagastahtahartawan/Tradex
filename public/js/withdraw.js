const $ = (s) => document.querySelector(s);
const fmt = (n) => '$' + Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const idr = (n) => 'Rp' + Number(n || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) { location.href = '/login.html'; throw new Error('unauthorized'); }
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
let balance = 0;
async function init() { const d = await api('/api/user/dashboard'); balance = d.user.balance; $('#withdrawBalance').textContent = fmt(balance); $('#accountField').value = d.account_id; }
function updatePayout() {
  const amount = parseFloat($('#amountInput').value) || 0;
  $('#payoutIdr').textContent = idr(amount * 16000);
  const valid = amount >= 10 && amount <= balance && $('#agreeRate').checked;
  $('#submitWithdraw').disabled = !valid;
}
$('#amountInput')?.addEventListener('input', updatePayout);
$('#agreeRate')?.addEventListener('change', updatePayout);
$('#withdrawForm')?.addEventListener('submit', async (e) => {
  e.preventDefault(); const msg = $('#msg'); msg.textContent = ''; msg.className = 'form-msg';
  try {
    const fd = new FormData(e.target);
    const data = await api('/api/user/withdraw', { method: 'POST', body: { amount: parseFloat(fd.get('amount')), bank: fd.get('bank'), account_number: fd.get('account_number'), account_name: fd.get('account_name') } });
    msg.textContent = `Penarikan simulasi #${data.transaction_id} berhasil ke ${data.destination}. Tidak ada uang yang dikirim.`; msg.className = 'form-msg ok';
    e.target.reset(); $('#payoutIdr').textContent = 'Rp0,00'; $('#submitWithdraw').disabled = true; init();
  } catch (err) { msg.textContent = err.message; msg.className = 'form-msg error'; }
});
const refresh = () => { if (!document.hidden) init().then(updatePayout).catch(() => {}); };
init(); setInterval(refresh, 5000); document.addEventListener('visibilitychange', refresh);
