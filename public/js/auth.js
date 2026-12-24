const $ = (s) => document.querySelector(s);
async function api(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Request gagal');
  return data;
}
const loginForm = $('#loginForm');
if (loginForm) loginForm.addEventListener('submit', async (e) => {
  e.preventDefault(); const msg = $('#msg'); msg.textContent = ''; msg.className = 'form-msg';
  try {
    const fd = new FormData(loginForm);
    const data = await api('/api/auth/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } });
    msg.textContent = 'Masuk berhasil. Mengalihkan...'; msg.className = 'form-msg ok';
    setTimeout(() => location.href = data.user.role === 'admin' ? '/admin.html' : '/dashboard.html', 500);
  } catch (err) { msg.textContent = err.message; msg.className = 'form-msg error'; }
});
const registerForm = $('#registerForm');
if (registerForm) registerForm.addEventListener('submit', async (e) => {
  e.preventDefault(); const msg = $('#msg'); msg.textContent = ''; msg.className = 'form-msg';
  try {
    const fd = new FormData(registerForm);
    await api('/api/auth/register', { method: 'POST', body: { full_name: fd.get('full_name'), email: fd.get('email'), phone: fd.get('phone'), password: fd.get('password') } });
    msg.textContent = 'Akun dibuat. Mengalihkan...'; msg.className = 'form-msg ok';
    setTimeout(() => location.href = '/dashboard.html', 500);
  } catch (err) { msg.textContent = err.message; msg.className = 'form-msg error'; }
});
