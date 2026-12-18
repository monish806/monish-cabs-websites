const msgEl = document.getElementById('authMessage');

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function setMessage(text, isError = false) {
  if (!msgEl) return;
  msgEl.textContent = text;
  msgEl.className = isError ? 'auth-msg error' : 'auth-msg';
}

async function postJson(url, payload) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
}

const loginForm = document.getElementById('loginForm');
if (loginForm) {
  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('');
    const btn = loginForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Signing in...';
    try {
      const payload = Object.fromEntries(new FormData(loginForm).entries());
      const res = await postJson('/api/auth/login', payload);
      setMessage(res.message);
      setTimeout(() => {
        window.location.href = '/';
      }, 450);
    } catch (err) {
      setMessage(err.message, true);
      btn.disabled = false;
      btn.textContent = 'Sign In →';
    }
  });
}

const registerForm = document.getElementById('registerForm');
if (registerForm) {
  registerForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('');
    const data = Object.fromEntries(new FormData(registerForm).entries());
    if (data.password !== data.confirmPassword) {
      setMessage('Passwords do not match.', true);
      return;
    }

    const btn = registerForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Creating account...';
    try {
      const res = await postJson('/api/auth/register', {
        name: data.name,
        phone: data.phone,
        email: data.email,
        password: data.password,
      });
      setMessage(res.message);
      setTimeout(() => {
        window.location.href = '/';
      }, 500);
    } catch (err) {
      setMessage(err.message, true);
      btn.disabled = false;
      btn.textContent = 'Create Account →';
    }
  });
}

const forgotForm = document.getElementById('forgotForm');
const resetForm = document.getElementById('resetForm');
const codeBanner = document.getElementById('codeBanner');
const resendBtn = document.getElementById('resendCodeBtn');
let activeIdentifier = '';

if (forgotForm && resetForm) {
  forgotForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('');
    const identifier = document.getElementById('forgotIdentifier').value.trim();
    const btn = forgotForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Generating code...';

    try {
      const res = await postJson('/api/auth/forgot-password', { identifier });
      activeIdentifier = identifier;
      forgotForm.hidden = true;
      resetForm.hidden = false;
      if (res.verificationCode) {
        codeBanner.innerHTML = `Verification code for <b>${esc(res.accountName || identifier)}</b>: <strong>${esc(res.verificationCode)}</strong>`;
        codeBanner.hidden = false;
      }
      setMessage(res.message);
    } catch (err) {
      setMessage(err.message, true);
    } finally {
      btn.disabled = false;
      btn.textContent = 'Get Verification Code →';
    }
  });

  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    setMessage('');
    const data = Object.fromEntries(new FormData(resetForm).entries());
    if (data.newPassword !== data.confirmPassword) {
      setMessage('New passwords do not match.', true);
      return;
    }

    const btn = resetForm.querySelector('button[type="submit"]');
    btn.disabled = true;
    btn.textContent = 'Updating password...';

    try {
      const res = await postJson('/api/auth/reset-password', {
        identifier: activeIdentifier,
        code: data.code.trim(),
        newPassword: data.newPassword,
      });
      setMessage(res.message);
      setTimeout(() => {
        window.location.href = '/login';
      }, 900);
    } catch (err) {
      setMessage(err.message, true);
      btn.disabled = false;
      btn.textContent = 'Update Password →';
    }
  });

  if (resendBtn) {
    resendBtn.addEventListener('click', () => {
      resetForm.hidden = true;
      forgotForm.hidden = false;
      codeBanner.hidden = true;
      setMessage('');
    });
  }
}
