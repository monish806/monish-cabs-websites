require('dotenv').config();
const express = require('express');
const session = require('express-session');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.join(__dirname, 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const files = {
  bookings: path.join(DATA_DIR, 'bookings.json'),
  enquiries: path.join(DATA_DIR, 'enquiries.json'),
  users: path.join(DATA_DIR, 'users.json'),
  resets: path.join(DATA_DIR, 'resets.json'),
};

for (const filePath of Object.values(files)) {
  if (!fs.existsSync(filePath)) {
    fs.writeFileSync(filePath, '[]', 'utf8');
  }
}

function readData(filePath) {
  try {
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeData(filePath, data) {
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
}

function clean(value, maxLen = 180) {
  return String(value || '')
    .trim()
    .replace(/[<>]/g, '')
    .slice(0, maxLen);
}

function digitsOnly(value) {
  return String(value || '').replace(/\D/g, '');
}

function makeId(prefix) {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
  return `${prefix}-${ts}-${rand}`;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, stored) {
  const [salt, key] = String(stored || '').split(':');
  if (!salt || !key) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function hashCode(code) {
  return crypto.createHash('sha256').update(String(code || '')).digest('hex');
}

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    email: user.email,
    createdAt: user.createdAt,
  };
}

function phonesMatch(a, b) {
  const da = digitsOnly(a);
  const db = digitsOnly(b);
  if (da.length < 8 || db.length < 8) return false;
  return da === db || da.endsWith(db.slice(-10)) || db.endsWith(da.slice(-10));
}

function findUserByIdentifier(identifier) {
  const raw = clean(identifier, 120).toLowerCase();
  if (!raw) return null;
  const users = readData(files.users);
  return (
    users.find(
      (u) => u.email.toLowerCase() === raw || phonesMatch(u.phone, raw)
    ) || null
  );
}

function getSessionUser(req) {
  const uid = req.session && req.session.userId;
  if (!uid) return null;
  return readData(files.users).find((u) => u.id === uid) || null;
}

app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));

app.use(
  session({
    name: 'monishcabs.sid',
    secret: process.env.SESSION_SECRET || 'dev-secret-change-before-deploy',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: 'auto',
      maxAge: 4 * 60 * 60 * 1000,
    },
  })
);

const publicWriteLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many requests. Please try again in a few minutes.' },
});

const lookupLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many lookup attempts. Please wait a moment.' },
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts. Please try again later.' },
});

app.use(express.static(path.join(__dirname, 'public')));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, timestamp: new Date().toISOString() });
});

app.get('/api/config', (_req, res) => {
  res.json({
    businessName: process.env.BUSINESS_NAME || 'Monish Cabs',
    phone: process.env.PHONE || '8610940470',
    email: process.env.EMAIL || 'monish23501486@gmail.com',
  });
});

app.post('/api/bookings', publicWriteLimiter, (req, res) => {
  const b = req.body || {};
  if (b.website) {
    return res.status(400).json({ message: 'Unable to submit request.' });
  }

  const booking = {
    id: makeId('CAB'),
    userId: req.session?.userId || null,
    name: clean(b.name, 80),
    phone: clean(b.phone, 20),
    email: clean(b.email, 120),
    tripType: clean(b.tripType, 30),
    pickup: clean(b.pickup, 160),
    dropoff: clean(b.dropoff, 160),
    travelDate: clean(b.travelDate, 10),
    travelTime: clean(b.travelTime, 5),
    passengers: Number(b.passengers),
    carType: clean(b.carType, 40),
    notes: clean(b.notes, 500),
    status: 'New',
    createdAt: new Date().toISOString(),
  };

  if (
    booking.name.length < 2 ||
    !/^[0-9+\-\s]{8,18}$/.test(booking.phone) ||
    !['Local', 'Outstation', 'Airport'].includes(booking.tripType) ||
    !booking.pickup ||
    !booking.dropoff ||
    booking.pickup.toLowerCase() === booking.dropoff.toLowerCase() ||
    !['Hatchback', 'Sedan', 'SUV'].includes(booking.carType) ||
    !Number.isInteger(booking.passengers) ||
    booking.passengers < 1 ||
    booking.passengers > 7
  ) {
    return res.status(400).json({
      message: 'Please check your name, phone, locations, trip and vehicle details.',
    });
  }

  if (booking.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(booking.email)) {
    return res.status(400).json({ message: 'Please enter a valid email.' });
  }

  const dt = new Date(`${booking.travelDate}T${booking.travelTime}`);
  if (Number.isNaN(dt.getTime()) || dt.getTime() < Date.now() - 5 * 60000) {
    return res.status(400).json({ message: 'Choose a valid future date and time.' });
  }

  const all = readData(files.bookings);
  all.unshift(booking);
  writeData(files.bookings, all);

  return res.status(201).json({
    message: 'Booking request received. We will contact you to confirm availability and fare.',
    bookingId: booking.id,
    booking: {
      id: booking.id,
      status: booking.status,
      tripType: booking.tripType,
      pickup: booking.pickup,
      dropoff: booking.dropoff,
      travelDate: booking.travelDate,
      travelTime: booking.travelTime,
      carType: booking.carType,
      passengers: booking.passengers,
    },
  });
});

app.get('/api/bookings/lookup', lookupLimiter, (req, res) => {
  const bookingId = clean(req.query.id, 40).toUpperCase();
  const phoneDigits = digitsOnly(req.query.phone);

  if (!bookingId || phoneDigits.length < 8) {
    return res.status(400).json({
      message: 'Enter both your Booking ID and phone number.',
    });
  }

  const all = readData(files.bookings);
  const found = all.find((item) => {
    const itemDigits = digitsOnly(item.phone);
    return (
      String(item.id || '').toUpperCase() === bookingId &&
      (itemDigits === phoneDigits ||
        itemDigits.endsWith(phoneDigits.slice(-10)) ||
        phoneDigits.endsWith(itemDigits.slice(-10)))
    );
  });

  if (!found) {
    return res.status(404).json({
      message: 'No matching booking found. Check your Booking ID and phone number.',
    });
  }

  return res.json({
    id: found.id,
    name: found.name,
    tripType: found.tripType,
    pickup: found.pickup,
    dropoff: found.dropoff,
    travelDate: found.travelDate,
    travelTime: found.travelTime,
    passengers: found.passengers,
    carType: found.carType,
    status: found.status,
    createdAt: found.createdAt,
    updatedAt: found.updatedAt || null,
  });
});

app.post('/api/enquiries', publicWriteLimiter, (req, res) => {
  const b = req.body || {};
  if (b.website) {
    return res.status(400).json({ message: 'Unable to submit.' });
  }

  const enquiry = {
    id: makeId('ENQ'),
    name: clean(b.name, 80),
    phone: clean(b.phone, 20),
    email: clean(b.email, 120),
    message: clean(b.message, 1000),
    status: 'New',
    createdAt: new Date().toISOString(),
  };

  if (
    enquiry.name.length < 2 ||
    !/^[0-9+\-\s]{8,18}$/.test(enquiry.phone) ||
    enquiry.message.length < 3
  ) {
    return res.status(400).json({
      message: 'Enter your name, valid phone number and message.',
    });
  }

  if (enquiry.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(enquiry.email)) {
    return res.status(400).json({ message: 'Enter a valid email.' });
  }

  const all = readData(files.enquiries);
  all.unshift(enquiry);
  writeData(files.enquiries, all);

  return res.status(201).json({
    message: 'Thank you. Your enquiry has been received.',
    enquiryId: enquiry.id,
  });
});

app.post('/api/auth/register', publicWriteLimiter, (req, res) => {
  const b = req.body || {};
  const name = clean(b.name, 80);
  const phone = clean(b.phone, 20);
  const email = clean(b.email, 120).toLowerCase();
  const password = String(b.password || '');

  if (
    name.length < 2 ||
    !/^[0-9+\-\s]{8,18}$/.test(phone) ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    password.length < 6 ||
    password.length > 100
  ) {
    return res.status(400).json({
      message: 'Enter a valid name, phone number, email and password (at least 6 characters).',
    });
  }

  const users = readData(files.users);
  const duplicate = users.find(
    (u) => u.email.toLowerCase() === email || phonesMatch(u.phone, phone)
  );
  if (duplicate) {
    return res.status(409).json({
      message: 'An account with this email or phone number already exists.',
    });
  }

  const user = {
    id: makeId('USR'),
    name,
    phone,
    email,
    passwordHash: hashPassword(password),
    createdAt: new Date().toISOString(),
  };

  users.unshift(user);
  writeData(files.users, users);

  const isAdmin = Boolean(req.session?.isAdmin);
  return req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({ message: 'Could not create session.' });
    }
    if (isAdmin) req.session.isAdmin = true;
    req.session.userId = user.id;
    return res.status(201).json({
      message: 'Account created successfully.',
      user: sanitizeUser(user),
    });
  });
});

app.post('/api/auth/login', loginLimiter, (req, res) => {
  const identifier = clean(req.body?.identifier, 120);
  const password = String(req.body?.password || '');

  if (!identifier || !password) {
    return res.status(400).json({ message: 'Enter your email or phone and password.' });
  }

  const user = findUserByIdentifier(identifier);
  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ message: 'Incorrect email/phone or password.' });
  }

  const isAdmin = Boolean(req.session?.isAdmin);
  return req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({ message: 'Could not start session.' });
    }
    if (isAdmin) req.session.isAdmin = true;
    req.session.userId = user.id;
    return res.json({
      message: 'Signed in successfully.',
      user: sanitizeUser(user),
    });
  });
});

app.post('/api/auth/logout', (req, res) => {
  if (!req.session) return res.json({ message: 'Signed out.' });
  delete req.session.userId;
  return req.session.save(() => res.json({ message: 'Signed out.' }));
});

app.get('/api/auth/me', (req, res) => {
  const user = getSessionUser(req);
  res.json({
    authenticated: Boolean(user),
    user: user ? sanitizeUser(user) : null,
  });
});

app.post('/api/auth/forgot-password', loginLimiter, (req, res) => {
  const identifier = clean(req.body?.identifier, 120);
  if (!identifier) {
    return res.status(400).json({ message: 'Enter your registered email or phone number.' });
  }

  const user = findUserByIdentifier(identifier);
  if (!user) {
    return res.status(404).json({
      message: 'No account found with that email or phone number.',
    });
  }

  const code = String(crypto.randomInt(100000, 999999));
  const resets = readData(files.resets).filter(
    (r) => r.userId !== user.id && r.expiresAt > Date.now()
  );
  resets.unshift({
    id: makeId('RST'),
    userId: user.id,
    codeHash: hashCode(code),
    expiresAt: Date.now() + 15 * 60 * 1000,
    createdAt: new Date().toISOString(),
  });
  writeData(files.resets, resets);

  return res.json({
    message: 'Verification code generated. Use it within 15 minutes to reset your password.',
    verificationCode: code,
    accountName: user.name,
  });
});

app.post('/api/auth/reset-password', loginLimiter, (req, res) => {
  const identifier = clean(req.body?.identifier, 120);
  const code = clean(req.body?.code, 12);
  const newPassword = String(req.body?.newPassword || '');

  if (!identifier || !code || newPassword.length < 6 || newPassword.length > 100) {
    return res.status(400).json({
      message: 'Enter your account email/phone, 6-digit code, and a new password (6+ characters).',
    });
  }

  const user = findUserByIdentifier(identifier);
  if (!user) {
    return res.status(404).json({ message: 'Account not found.' });
  }

  const resets = readData(files.resets);
  const codeHash = hashCode(code);
  const match = resets.find(
    (r) => r.userId === user.id && r.codeHash === codeHash && r.expiresAt > Date.now()
  );

  if (!match) {
    return res.status(400).json({ message: 'Invalid or expired verification code.' });
  }

  const users = readData(files.users);
  const idx = users.findIndex((u) => u.id === user.id);
  if (idx < 0) {
    return res.status(404).json({ message: 'Account not found.' });
  }

  users[idx].passwordHash = hashPassword(newPassword);
  users[idx].updatedAt = new Date().toISOString();
  writeData(files.users, users);

  const remaining = resets.filter((r) => r.userId !== user.id && r.expiresAt > Date.now());
  writeData(files.resets, remaining);

  return res.json({ message: 'Password reset successfully. You can now sign in.' });
});

app.get('/api/my-bookings', (req, res) => {
  const user = getSessionUser(req);
  if (!user) {
    return res.status(401).json({ message: 'Please sign in to view your bookings.' });
  }
  const bookings = readData(files.bookings).filter(
    (b) =>
      b.userId === user.id ||
      phonesMatch(b.phone, user.phone) ||
      (b.email && b.email.toLowerCase() === user.email.toLowerCase())
  );
  return res.json(bookings);
});

function requireAdmin(req, res, next) {
  if (req.session && req.session.isAdmin) {
    return next();
  }
  return res.status(401).json({ message: 'Admin login required.' });
}

app.post('/api/admin/login', loginLimiter, (req, res) => {
  const username = String(req.body?.username || '');
  const password = String(req.body?.password || '');

  if (
    username !== (process.env.ADMIN_USERNAME || 'admin') ||
    password !== (process.env.ADMIN_PASSWORD || 'ChangeThisPassword123!')
  ) {
    return res.status(401).json({ message: 'Incorrect username or password.' });
  }

  return req.session.regenerate((err) => {
    if (err) {
      return res.status(500).json({ message: 'Could not start session.' });
    }
    req.session.isAdmin = true;
    return res.json({ message: 'Logged in.' });
  });
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  req.session.destroy(() => res.json({ message: 'Logged out.' }));
});

app.get('/api/admin/me', (req, res) => {
  res.json({ authenticated: Boolean(req.session && req.session.isAdmin) });
});

app.get('/api/admin/bookings', requireAdmin, (_req, res) => {
  res.json(readData(files.bookings));
});

app.patch('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const status = clean(req.body?.status, 20);
  const allowed = ['New', 'Confirmed', 'Completed', 'Cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const all = readData(files.bookings);
  const idx = all.findIndex((item) => item.id === req.params.id);
  if (idx < 0) {
    return res.status(404).json({ message: 'Booking not found.' });
  }

  all[idx].status = status;
  all[idx].updatedAt = new Date().toISOString();
  writeData(files.bookings, all);
  return res.json({ message: 'Updated.', booking: all[idx] });
});

app.delete('/api/admin/bookings/:id', requireAdmin, (req, res) => {
  const all = readData(files.bookings);
  const filtered = all.filter((item) => item.id !== req.params.id);
  if (filtered.length === all.length) {
    return res.status(404).json({ message: 'Booking not found.' });
  }
  writeData(files.bookings, filtered);
  return res.json({ message: 'Booking removed.' });
});

app.get('/api/admin/enquiries', requireAdmin, (_req, res) => {
  res.json(readData(files.enquiries));
});

app.patch('/api/admin/enquiries/:id', requireAdmin, (req, res) => {
  const status = clean(req.body?.status, 20);
  const allowed = ['New', 'Replied'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ message: 'Invalid status.' });
  }

  const all = readData(files.enquiries);
  const idx = all.findIndex((item) => item.id === req.params.id);
  if (idx < 0) {
    return res.status(404).json({ message: 'Enquiry not found.' });
  }

  all[idx].status = status;
  all[idx].updatedAt = new Date().toISOString();
  writeData(files.enquiries, all);
  return res.json({ message: 'Updated.', enquiry: all[idx] });
});

app.delete('/api/admin/enquiries/:id', requireAdmin, (req, res) => {
  const all = readData(files.enquiries);
  const filtered = all.filter((item) => item.id !== req.params.id);
  if (filtered.length === all.length) {
    return res.status(404).json({ message: 'Enquiry not found.' });
  }
  writeData(files.enquiries, filtered);
  return res.json({ message: 'Enquiry removed.' });
});

app.get('/login', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

app.get('/forgot-password', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'forgot-password.html'));
});

app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.get('*', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Monish Cabs running at http://localhost:${PORT}`);
});
