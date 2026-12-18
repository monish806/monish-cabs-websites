const bookingForm = document.getElementById('bookingForm');
const bookingMessage = document.getElementById('bookingMessage');
const bookingReceipt = document.getElementById('bookingReceipt');
const receiptIdEl = document.getElementById('receiptId');
const receiptSummaryEl = document.getElementById('receiptSummary');
const copyBookingBtn = document.getElementById('copyBookingId');

const trackForm = document.getElementById('trackForm');
const trackMessage = document.getElementById('trackMessage');
const trackResult = document.getElementById('trackResult');
const trackIdInput = document.getElementById('trackId');
const trackPhoneInput = document.getElementById('trackPhone');

const enquiryForm = document.getElementById('enquiryForm');
const enquiryMessage = document.getElementById('enquiryMessage');

const toast = document.getElementById('toast');
const dateInput = document.getElementById('travelDate');
const timeInput = document.getElementById('travelTime');
const tripTypeSelect = document.getElementById('tripTypeSelect');
const carTypeSelect = document.getElementById('carTypeSelect');
const quickBookSection = document.getElementById('booking');

const menuToggle = document.getElementById('menuToggle');
const nav = document.getElementById('nav');

function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function defaultDateTime() {
  const soon = new Date(Date.now() + 30 * 60 * 1000);
  dateInput.min = localDate(new Date());
  if (!dateInput.value) dateInput.value = localDate(soon);
  if (!timeInput.value) {
    timeInput.value = `${String(soon.getHours()).padStart(2, '0')}:${String(soon.getMinutes()).padStart(2, '0')}`;
  }
}

function notify(text) {
  toast.textContent = text;
  toast.classList.add('show');
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => toast.classList.remove('show'), 3200);
}

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]));
}

function closeMenu() {
  nav.classList.remove('open');
  menuToggle.setAttribute('aria-expanded', 'false');
}

menuToggle.addEventListener('click', (e) => {
  e.stopPropagation();
  const open = nav.classList.toggle('open');
  menuToggle.setAttribute('aria-expanded', String(open));
});

document.querySelectorAll('#nav a').forEach((link) => {
  link.addEventListener('click', closeMenu);
});

document.addEventListener('click', (e) => {
  if (nav.classList.contains('open') && !nav.contains(e.target) && e.target !== menuToggle) {
    closeMenu();
  }
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') closeMenu();
});

document.querySelectorAll('[data-trip]').forEach((link) => {
  link.addEventListener('click', () => {
    tripTypeSelect.value = link.dataset.trip;
    quickBookSection.classList.add('flash');
    setTimeout(() => quickBookSection.classList.remove('flash'), 900);
    notify(`Selected ${link.dataset.trip} trip`);
  });
});

document.querySelectorAll('[data-car]').forEach((link) => {
  link.addEventListener('click', () => {
    carTypeSelect.value = link.dataset.car;
    quickBookSection.classList.add('flash');
    setTimeout(() => quickBookSection.classList.remove('flash'), 900);
    notify(`Selected ${link.dataset.car}`);
  });
});

copyBookingBtn.addEventListener('click', async () => {
  const id = receiptIdEl.textContent.trim();
  if (!id) return;
  try {
    await navigator.clipboard.writeText(id);
    notify('Booking ID copied!');
  } catch {
    notify(`Booking ID: ${id}`);
  }
});

bookingForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  bookingMessage.textContent = '';
  bookingReceipt.hidden = true;

  const button = bookingForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Sending request...';

  const data = Object.fromEntries(new FormData(bookingForm).entries());
  data.passengers = Number(data.passengers);

  try {
    const res = await fetch('/api/bookings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Could not submit booking.');

    bookingMessage.textContent = `${result.message} Reference: ${result.bookingId}`;
    bookingMessage.className = 'form-message wide';

    receiptIdEl.textContent = result.bookingId;
    receiptSummaryEl.textContent = `${data.tripType} (${data.carType}, ${data.passengers} passenger${data.passengers > 1 ? 's' : ''}) from ${data.pickup} to ${data.dropoff} on ${data.travelDate} at ${data.travelTime}.`;
    bookingReceipt.hidden = false;

    trackIdInput.value = result.bookingId;
    trackPhoneInput.value = data.phone;

    bookingForm.reset();
    defaultDateTime();
    loadUserSession();
    notify('Booking request sent!');
  } catch (err) {
    bookingMessage.textContent = err.message;
    bookingMessage.className = 'form-message wide error';
  } finally {
    button.disabled = false;
    button.textContent = 'Send booking request →';
  }
});

trackForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  trackMessage.textContent = '';
  trackResult.hidden = true;

  const button = trackForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Checking...';

  const params = new URLSearchParams({
    id: trackIdInput.value.trim(),
    phone: trackPhoneInput.value.trim(),
  });

  try {
    const res = await fetch(`/api/bookings/lookup?${params.toString()}`);
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Could not look up booking.');

    trackResult.innerHTML = `
      <div><small>BOOKING ID</small><strong>${esc(data.id)}</strong></div>
      <div><small>STATUS</small><span class="status-pill ${esc(data.status)}">${esc(data.status)}</span></div>
      <div><small>ROUTE</small><strong>${esc(data.pickup)} → ${esc(data.dropoff)}</strong></div>
      <div><small>SCHEDULE &amp; CAB</small><strong>${esc(data.travelDate)} ${esc(data.travelTime)} (${esc(data.carType)})</strong></div>
    `;
    trackResult.hidden = false;
  } catch (err) {
    trackMessage.textContent = err.message;
    trackMessage.className = 'form-message error';
  } finally {
    button.disabled = false;
    button.textContent = 'Check status';
  }
});

enquiryForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  enquiryMessage.textContent = '';

  const button = enquiryForm.querySelector('button[type="submit"]');
  button.disabled = true;
  button.textContent = 'Sending...';

  const data = Object.fromEntries(new FormData(enquiryForm).entries());

  try {
    const res = await fetch('/api/enquiries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message || 'Could not send enquiry.');

    enquiryMessage.textContent = result.message;
    enquiryMessage.className = 'form-message';
    enquiryForm.reset();
    notify('Enquiry sent!');
  } catch (err) {
    enquiryMessage.textContent = err.message;
    enquiryMessage.className = 'form-message error';
  } finally {
    button.disabled = false;
    button.textContent = 'Send enquiry →';
  }
});

async function loadConfig() {
  try {
    const res = await fetch('/api/config');
    if (!res.ok) return;
    const cfg = await res.json();
    if (cfg.phone) {
      document.querySelectorAll('.js-phone-text').forEach((el) => { el.textContent = cfg.phone; });
      document.querySelectorAll('.js-phone-link').forEach((el) => { el.href = `tel:${cfg.phone}`; });
    }
    if (cfg.email) {
      document.querySelectorAll('.js-email-text').forEach((el) => { el.textContent = cfg.email; });
      document.querySelectorAll('.js-email-link').forEach((el) => { el.href = `mailto:${cfg.email}`; });
    }
    if (cfg.businessName) {
      document.querySelectorAll('.js-business-name').forEach((el) => { el.textContent = cfg.businessName; });
      const parts = cfg.businessName.trim().split(/\s+/);
      if (parts.length >= 2) {
        const first = parts[0].toUpperCase();
        const rest = parts.slice(1).join(' ').toUpperCase();
        document.querySelectorAll('.js-brand-first').forEach((el) => { el.textContent = first; });
        document.querySelectorAll('.js-brand-last').forEach((el) => { el.textContent = rest; });
      }
    }
  } catch {
    // Keep static defaults if config fetch fails
  }
}

const installAppBtn = document.getElementById('installAppBtn');
const installModal = document.getElementById('installModal');
const closeInstallModal = document.getElementById('closeInstallModal');
const doneInstallBtn = document.getElementById('doneInstallBtn');
const copyAppLinkBtn = document.getElementById('copyAppLinkBtn');

let deferredInstallPrompt = null;

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferredInstallPrompt = e;
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  if (installAppBtn) {
    installAppBtn.querySelector('span').textContent = 'App Installed';
  }
  notify('Monish Cabs app installed!');
});

function closeInstallDialog() {
  if (installModal) installModal.hidden = true;
}

if (installAppBtn) {
  if (window.matchMedia('(display-mode: standalone)').matches) {
    installAppBtn.querySelector('span').textContent = 'App Ready';
  }
  installAppBtn.addEventListener('click', async () => {
    if (deferredInstallPrompt) {
      deferredInstallPrompt.prompt();
      const choice = await deferredInstallPrompt.userChoice.catch(() => ({ outcome: 'dismissed' }));
      deferredInstallPrompt = null;
      if (choice.outcome === 'accepted') {
        notify('Installing Monish Cabs app...');
      }
      return;
    }
    if (installModal) installModal.hidden = false;
  });
}

if (closeInstallModal) closeInstallModal.addEventListener('click', closeInstallDialog);
if (doneInstallBtn) doneInstallBtn.addEventListener('click', closeInstallDialog);
if (installModal) {
  installModal.addEventListener('click', (e) => {
    if (e.target === installModal) closeInstallDialog();
  });
}
if (copyAppLinkBtn) {
  copyAppLinkBtn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      notify('Website link copied!');
    } catch {
      notify(window.location.href);
    }
  });
}

async function loadMyBookings() {
  const box = document.getElementById('myBookingsBox');
  const list = document.getElementById('myBookingsList');
  if (!box || !list) return;
  try {
    const res = await fetch('/api/my-bookings');
    if (!res.ok) {
      box.hidden = true;
      return;
    }
    const items = await res.json();
    box.hidden = false;
    if (!items.length) {
      list.innerHTML = '<p style="font-size:13px;color:#5d6366;">No bookings under your account yet.</p>';
      return;
    }
    list.innerHTML = items
      .slice(0, 8)
      .map(
        (b) => `
        <div class="my-booking-item">
          <div>
            <strong>${esc(b.pickup)} → ${esc(b.dropoff)}</strong>
            <small>${esc(b.id)} · ${esc(b.travelDate)} ${esc(b.travelTime)} · ${esc(b.carType)} (${esc(b.tripType)})</small>
          </div>
          <span class="status-pill ${esc(b.status)}">${esc(b.status)}</span>
        </div>`
      )
      .join('');
  } catch {
    box.hidden = true;
  }
}

async function loadUserSession() {
  const toplineAuth = document.getElementById('toplineAuth');
  const navLoginLink = document.getElementById('navLoginLink');
  const navRegisterLink = document.getElementById('navRegisterLink');
  const box = document.getElementById('myBookingsBox');
  try {
    const res = await fetch('/api/auth/me');
    if (!res.ok) return;
    const data = await res.json();
    if (!data.authenticated || !data.user) {
      if (toplineAuth) toplineAuth.innerHTML = '<a href="/login">Login</a> · <a href="/register">Register</a>';
      if (navLoginLink) navLoginLink.hidden = false;
      if (navRegisterLink) navRegisterLink.hidden = false;
      if (box) box.hidden = true;
      return;
    }

    const u = data.user;
    if (toplineAuth) {
      toplineAuth.innerHTML = `Hi, <b>${esc(u.name)}</b> · <button type="button" class="topline-logout" id="logoutUserBtn">Sign Out</button>`;
      document.getElementById('logoutUserBtn').addEventListener('click', async () => {
        await fetch('/api/auth/logout', { method: 'POST' });
        notify('Signed out.');
        loadUserSession();
      });
    }
    if (navLoginLink) navLoginLink.hidden = true;
    if (navRegisterLink) navRegisterLink.hidden = true;

    const bName = bookingForm.querySelector('input[name="name"]');
    const bPhone = bookingForm.querySelector('input[name="phone"]');
    const bEmail = bookingForm.querySelector('input[name="email"]');
    if (bName && !bName.value) bName.value = u.name;
    if (bPhone && !bPhone.value) bPhone.value = u.phone;
    if (bEmail && !bEmail.value) bEmail.value = u.email;

    const eName = enquiryForm.querySelector('input[name="name"]');
    const ePhone = enquiryForm.querySelector('input[name="phone"]');
    const eEmail = enquiryForm.querySelector('input[name="email"]');
    if (eName && !eName.value) eName.value = u.name;
    if (ePhone && !ePhone.value) ePhone.value = u.phone;
    if (eEmail && !eEmail.value) eEmail.value = u.email;

    loadMyBookings();
  } catch {
    // Ignore session check failure
  }
}

document.getElementById('year').textContent = new Date().getFullYear();
defaultDateTime();
loadConfig();
loadUserSession();
