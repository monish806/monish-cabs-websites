const loginSection = document.getElementById('login');
const dashSection = document.getElementById('dashboard');
const loginMsg = document.getElementById('loginMessage');
const bookingsPanel = document.getElementById('bookingsPanel');
const enquiriesPanel = document.getElementById('enquiriesPanel');
const bookingFilters = document.getElementById('bookingFilters');
const searchInput = document.getElementById('searchInput');
const statusFilter = document.getElementById('statusFilter');

let allBookings = [];
let allEnquiries = [];

async function api(url, opt = {}) {
  const res = await fetch(url, {
    ...opt,
    headers: { 'Content-Type': 'application/json', ...(opt.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Request failed');
  return data;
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

function formatIso(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString();
}

function renderBookings() {
  const query = searchInput.value.trim().toLowerCase();
  const statusVal = statusFilter.value;

  const filtered = allBookings.filter((b) => {
    if (statusVal !== 'All' && b.status !== statusVal) return false;
    if (!query) return true;
    const hay = [b.id, b.name, b.phone, b.email, b.pickup, b.dropoff, b.carType, b.tripType]
      .join(' ')
      .toLowerCase();
    return hay.includes(query);
  });

  const tbody = document.getElementById('rows');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="6">No matching bookings found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (b) => `
      <tr>
        <td data-label="Customer">
          <b>${esc(b.name)}</b>
          <span class="sub"><a class="phone-link" href="tel:${esc(b.phone)}">${esc(b.phone)}</a></span>
          ${b.email ? `<span class="sub">${esc(b.email)}</span>` : ''}
          <span class="sub">${esc(b.id)}</span>
        </td>
        <td data-label="Trip">
          ${esc(b.tripType)}
          <span class="sub">${esc(b.passengers)} passenger(s)</span>
        </td>
        <td data-label="Route & Notes">
          ${esc(b.pickup)}
          <span class="sub">↓ ${esc(b.dropoff)}</span>
          ${b.notes ? `<div class="note-box">${esc(b.notes)}</div>` : ''}
        </td>
        <td data-label="Date / time">
          ${esc(b.travelDate)} ${esc(b.travelTime)}
          <span class="sub">Sent: ${esc(formatIso(b.createdAt))}</span>
        </td>
        <td data-label="Vehicle">${esc(b.carType)}</td>
        <td data-label="Status">
          <div class="status-controls">
            <select class="status" data-booking-id="${esc(b.id)}">
              <option ${b.status === 'New' ? 'selected' : ''}>New</option>
              <option ${b.status === 'Confirmed' ? 'selected' : ''}>Confirmed</option>
              <option ${b.status === 'Completed' ? 'selected' : ''}>Completed</option>
              <option ${b.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
            </select>
            <button type="button" class="delete-btn" data-delete-booking="${esc(b.id)}">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join('');
}

function renderEnquiries() {
  const tbody = document.getElementById('enquiryRows');
  if (!allEnquiries.length) {
    tbody.innerHTML = '<tr><td colspan="4">No enquiries yet.</td></tr>';
    return;
  }

  tbody.innerHTML = allEnquiries
    .map(
      (enq) => `
      <tr>
        <td data-label="Customer">
          <b>${esc(enq.name)}</b>
          <span class="sub"><a class="phone-link" href="tel:${esc(enq.phone)}">${esc(enq.phone)}</a></span>
          ${enq.email ? `<span class="sub">${esc(enq.email)}</span>` : ''}
          <span class="sub">${esc(enq.id)}</span>
        </td>
        <td data-label="Message">${esc(enq.message)}</td>
        <td data-label="Received">${esc(formatIso(enq.createdAt))}</td>
        <td data-label="Status">
          <div class="status-controls">
            <select class="status" data-enquiry-id="${esc(enq.id)}">
              <option ${enq.status === 'New' || !enq.status ? 'selected' : ''}>New</option>
              <option ${enq.status === 'Replied' ? 'selected' : ''}>Replied</option>
            </select>
            <button type="button" class="delete-btn" data-delete-enquiry="${esc(enq.id)}">Delete</button>
          </div>
        </td>
      </tr>`
    )
    .join('');
}

async function load() {
  const [bookings, enquiries] = await Promise.all([
    api('/api/admin/bookings'),
    api('/api/admin/enquiries'),
  ]);
  allBookings = bookings;
  allEnquiries = enquiries;

  document.getElementById('total').textContent = bookings.length;
  document.getElementById('new').textContent = bookings.filter((x) => x.status === 'New').length;
  document.getElementById('confirmed').textContent = bookings.filter((x) => x.status === 'Confirmed').length;
  document.getElementById('enquiriesCount').textContent = enquiries.length;

  renderBookings();
  renderEnquiries();
}

async function check() {
  const session = await api('/api/admin/me');
  loginSection.hidden = session.authenticated;
  dashSection.hidden = !session.authenticated;
  if (session.authenticated) {
    await load();
  }
}

document.getElementById('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  loginMsg.textContent = '';
  try {
    await api('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify(Object.fromEntries(new FormData(e.target).entries())),
    });
    e.target.reset();
    await check();
  } catch (err) {
    loginMsg.textContent = err.message;
  }
});

document.getElementById('logout').addEventListener('click', async () => {
  await api('/api/admin/logout', { method: 'POST', body: '{}' });
  await check();
});

document.getElementById('refreshBtn').addEventListener('click', () => {
  load().catch((err) => alert(err.message));
});

document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    const isBookings = tab.dataset.tab === 'bookings';
    bookingsPanel.hidden = !isBookings;
    bookingFilters.hidden = !isBookings;
    enquiriesPanel.hidden = isBookings;
  });
});

searchInput.addEventListener('input', renderBookings);
statusFilter.addEventListener('change', renderBookings);

document.getElementById('rows').addEventListener('change', async (e) => {
  const select = e.target.closest('[data-booking-id]');
  if (!select) return;
  try {
    await api(`/api/admin/bookings/${encodeURIComponent(select.dataset.bookingId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: select.value }),
    });
    await load();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('rows').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-delete-booking]');
  if (!btn) return;
  if (!confirm('Delete this booking request?')) return;
  try {
    await api(`/api/admin/bookings/${encodeURIComponent(btn.dataset.deleteBooking)}`, {
      method: 'DELETE',
    });
    await load();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('enquiryRows').addEventListener('change', async (e) => {
  const select = e.target.closest('[data-enquiry-id]');
  if (!select) return;
  try {
    await api(`/api/admin/enquiries/${encodeURIComponent(select.dataset.enquiryId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: select.value }),
    });
    await load();
  } catch (err) {
    alert(err.message);
  }
});

document.getElementById('enquiryRows').addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-delete-enquiry]');
  if (!btn) return;
  if (!confirm('Delete this enquiry?')) return;
  try {
    await api(`/api/admin/enquiries/${encodeURIComponent(btn.dataset.deleteEnquiry)}`, {
      method: 'DELETE',
    });
    await load();
  } catch (err) {
    alert(err.message);
  }
});

check().catch((err) => {
  loginMsg.textContent = err.message;
});
