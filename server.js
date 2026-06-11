require('dotenv').config();

const path = require('path');
const fs = require('fs');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { query } = require('./db');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const AUTH_COOKIE = 'raha_auth';
const ROOT = __dirname;
const UPLOAD_ROOT = path.join(ROOT, 'uploads');

if (!fs.existsSync(UPLOAD_ROOT)) fs.mkdirSync(UPLOAD_ROOT, { recursive: true });

app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
app.use(express.static(ROOT));
app.use('/uploads', express.static(UPLOAD_ROOT));

const upload = multer({
  storage: multer.diskStorage({
    destination(req, file, cb) {
      const userId = req.auth?.id || 'guest';
      const target = path.join(UPLOAD_ROOT, String(userId));
      fs.mkdirSync(target, { recursive: true });
      cb(null, target);
    },
    filename(req, file, cb) {
      const safe = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
      cb(null, `${Date.now()}_${safe}`);
    },
  }),
});

function signUser(user) {
  return jwt.sign({ id: user.id, role: user.role, email: user.email }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: false,
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
}

function roleDashboard(role, user) {
  if (role === 'patient')   return 'patientdashboard.html';
  if (role === 'admin')     return 'admindashboard.html';
  if (role === 'therapist') {
    if (!user) return 'therapistdashboard.html';
    const status = user.profile?.verification_status;
    if (status !== 'approved') return 'therapist-pending.html';
    if (!user.subscription_active) return 'therapistsub.html';
    return 'therapistdashboard.html';
  }
  return 'patientdashboard.html';
}

function roleOnboarding(role) {
  if (role === 'therapist') return 'therapist-onboarding.html';
  if (role === 'admin') return 'admin-onboarding.html';
  return 'patient-onboarding.html';
}

async function loadUserById(userId) {
  const users = await query('SELECT id, first_name, last_name, email, phone, role, is_active, created_at FROM users WHERE id = ?', [userId]);
  const user = users[0];
  if (!user) return null;

  let profile = null;
  let onboardingComplete = false;

  if (user.role === 'patient') {
    const rows = await query('SELECT * FROM patients WHERE user_id = ?', [user.id]);
    profile = rows[0] || null;
    onboardingComplete = !!profile;
  } else if (user.role === 'therapist') {
    const rows = await query('SELECT * FROM therapists WHERE user_id = ?', [user.id]);
    profile = rows[0] || null;
    onboardingComplete = !!profile;
    // Check active subscription
    const subRows = await query(
      "SELECT id FROM therapist_subscriptions WHERE therapist_id = ? AND status = 'active' AND expires_at > NOW() LIMIT 1",
      [user.id]
    );
    user.subscription_active = subRows.length > 0;
  } else {
    const rows = await query('SELECT settings FROM user_settings WHERE user_id = ?', [user.id]);
    if (rows[0]?.settings) {
      try {
        profile = typeof rows[0].settings === 'string' ? JSON.parse(rows[0].settings) : rows[0].settings;
      } catch {
        profile = rows[0].settings;
      }
    }
    onboardingComplete = !!profile;
  }

  return {
    ...user,
    profile,
    onboardingComplete,
    nextUrl: onboardingComplete ? roleDashboard(user.role, {...user, profile, subscription_active: user.subscription_active}) : roleOnboarding(user.role),
  };
}

async function authMiddleware(req, res, next) {
  const token = req.cookies[AUTH_COOKIE];
  if (!token) return res.status(401).json({ message: 'Not authenticated' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await loadUserById(payload.id);
    if (!user) return res.status(401).json({ message: 'Not authenticated' });
    req.auth = user;
    next();
  } catch {
    return res.status(401).json({ message: 'Not authenticated' });
  }
}

async function parsePasswordMatches(storedHash, plainPassword) {
  if (!storedHash) return false;
  if (storedHash.startsWith('$2')) {
    return bcrypt.compare(plainPassword, storedHash);
  }
  return storedHash === plainPassword;
}

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  res.json({ user: req.auth });
});
app.post('/api/auth/signup', async (req, res) => {
  try {
    const firstName = String(req.body.firstName || '').trim();
    const lastName = String(req.body.lastName || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const phone = String(req.body.phone || '').trim();
    const password = String(req.body.password || '');
    const role = ['patient', 'therapist', 'admin'].includes(req.body.role) ? req.body.role : 'patient';

    if (!firstName || !lastName || !email || !password) {
      return res.status(400).json({ message: 'Missing required signup fields' });
    }

    const existing = await query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length) {
      return res.status(409).json({ message: 'Email is already registered' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const result = await query(
      'INSERT INTO users (first_name, last_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?, ?)',
      [firstName, lastName, email, phone, passwordHash, role]
    );

    const user = await loadUserById(result.insertId);
    const token = signUser(user);
    setAuthCookie(res, token);

    res.json({
      message: 'Signup successful',
      user,
      nextUrl: roleOnboarding(role),
    });
  } catch (error) {
    console.error('Signup error:', error);
    res.status(500).json({ message: 'Signup failed' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      return res.status(400).json({ message: 'Missing email or password' });
    }

    const rows = await query('SELECT id, password_hash FROM users WHERE email = ?', [email]);
    const row = rows[0];
    if (!row) return res.status(401).json({ message: 'Invalid credentials' });

    const ok = await parsePasswordMatches(row.password_hash, password);
    if (!ok) return res.status(401).json({ message: 'Invalid credentials' });

    const user = await loadUserById(row.id);
    const token = signUser(user);
    setAuthCookie(res, token);

    res.json({
      message: 'Login successful',
      user,
      nextUrl: user.nextUrl,
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
});

app.post('/api/auth/logout', (req, res) => {
  res.clearCookie(AUTH_COOKIE);
  res.json({ message: 'Logged out' });
});

app.post('/api/onboarding/patient', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'patient') return res.status(403).json({ message: 'Invalid role' });

    const body = req.body;
    const symptoms = Array.isArray(body.symptoms)
      ? body.symptoms
      : String(body.symptoms || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);

    await query(
      `INSERT INTO patients
        (user_id, dob, gender, city, occupation, marital_status, therapy_experience, previous_therapy, symptoms, severity, preferred_language, preferred_gender, session_format, budget, therapist_path, emergency_consent)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
        dob = VALUES(dob),
        gender = VALUES(gender),
        city = VALUES(city),
        occupation = VALUES(occupation),
        marital_status = VALUES(marital_status),
        therapy_experience = VALUES(therapy_experience),
        previous_therapy = VALUES(previous_therapy),
        symptoms = VALUES(symptoms),
        severity = VALUES(severity),
        preferred_language = VALUES(preferred_language),
        preferred_gender = VALUES(preferred_gender),
        session_format = VALUES(session_format),
        budget = VALUES(budget),
        therapist_path = VALUES(therapist_path),
        emergency_consent = VALUES(emergency_consent)`,
      [
        req.auth.id,
        body.dob || null,
        body.gender || null,
        body.city || null,
        body.occupation || null,
        body.maritalStatus || null,
        body.therapyExperience || null,
        body.previousTherapyText || null,
        JSON.stringify(symptoms),
        body.severity || null,
        body.preferredLanguage || null,
        body.preferredGender || null,
        body.sessionFormat || null,
        body.budget || null,
        body.therapistPath || null,
        body.emergencyConsent ? 1 : 0,
      ]
    );

    res.json({ message: 'Patient onboarding saved', nextUrl: 'patientdashboard.html' });
  } catch (error) {
    console.error('Patient onboarding error:', error);
    res.status(500).json({ message: 'Patient onboarding failed' });
  }
});

app.post('/api/onboarding/therapist', authMiddleware, upload.fields([
  { name: 'diploma', maxCount: 1 },
  { name: 'license', maxCount: 1 },
  { name: 'id', maxCount: 1 },
  { name: 'photo', maxCount: 1 },
]), async (req, res) => {
  try {
    if (req.auth.role !== 'therapist') return res.status(403).json({ message: 'Invalid role' });

    const body = req.body;
    const specialties = String(body.specialties || '').split(',').map(s => s.trim()).filter(Boolean);
    const languages = String(body.languages || '').split(',').map(s => s.trim()).filter(Boolean);
    const availableDays = String(body.availableDays || '').split(',').map(s => s.trim()).filter(Boolean);

    await query(
      `INSERT INTO therapists
        (user_id, license_number, years_experience, primary_specialization, specialties, languages, session_fee, available_days, available_hours, practice_address, bio, documents, verification_status, submitted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())
       ON DUPLICATE KEY UPDATE
        license_number = VALUES(license_number),
        years_experience = VALUES(years_experience),
        primary_specialization = VALUES(primary_specialization),
        specialties = VALUES(specialties),
        languages = VALUES(languages),
        session_fee = VALUES(session_fee),
        available_days = VALUES(available_days),
        available_hours = VALUES(available_hours),
        practice_address = VALUES(practice_address),
        bio = VALUES(bio),
        documents = VALUES(documents),
        verification_status = 'pending',
        submitted_at = NOW()`,
      [
        req.auth.id,
        body.licenseNumber || null,
        body.yearsExperience || null,
        body.primarySpecialization || null,
        JSON.stringify(specialties),
        JSON.stringify(languages),
        body.sessionFee ? Number(body.sessionFee) : null,
        JSON.stringify(availableDays),
        body.availableHours || null,
        body.practiceAddress || null,
        body.bio || null,
        JSON.stringify(
          Object.entries(req.files || {}).flatMap(([type, files]) =>
            files.map(file => ({ type, name: file.originalname, path: `/uploads/${req.auth.id}/${file.filename}` }))
          )
        ),
      ]
    );

    const fileEntries = Object.entries(req.files || {});
    for (const [type, files] of fileEntries) {
      for (const file of files) {
        const publicPath = `/uploads/${req.auth.id}/${file.filename}`;
        await query(
          'INSERT INTO verification_documents (therapist_id, doc_type, file_name, file_path, status) VALUES (?, ?, ?, ?, ?)',
          [req.auth.id, type, file.originalname, publicPath, 'pending']
        );
        if (type === 'photo') {
          await query(
            'INSERT INTO media_files (user_id, file_name, file_path, mime_type, file_size, usage_type) VALUES (?, ?, ?, ?, ?, ?)',
            [req.auth.id, file.originalname, publicPath, file.mimetype, file.size, 'profile']
          );
        }
      }
    }

    res.json({ message: 'Therapist onboarding saved', nextUrl: 'therapist-pending.html' });
  } catch (error) {
    console.error('Therapist onboarding error:', error);
    res.status(500).json({ message: 'Therapist onboarding failed' });
  }
});

app.post('/api/onboarding/admin', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'admin') return res.status(403).json({ message: 'Invalid role' });

    const body = req.body;
    const settings = {
      adminProfile: {
        employeeId: body.employeeId || null,
        department: body.department || null,
        adminRole: body.adminRole || null,
        accessLevel: body.accessLevel || null,
        confidentialityAccepted: !!body.agreement,
        activatedAt: new Date().toISOString(),
      },
    };

    await query(
      `INSERT INTO user_settings (user_id, settings)
       VALUES (?, ?)
       ON DUPLICATE KEY UPDATE settings = VALUES(settings)`,
      [req.auth.id, JSON.stringify(settings)]
    );

    res.json({ message: 'Admin onboarding saved', nextUrl: 'admindashboard.html' });
  } catch (error) {
    console.error('Admin onboarding error:', error);
    res.status(500).json({ message: 'Admin onboarding failed' });
  }
});

app.get('/api/sessions/me', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'patient') return res.json({ sessions: [] });

    const sessions = await query(
      `SELECT id, therapist_name, therapist_initials, therapist_city, session_date, session_time, duration_minutes, format, notes, base_fee, platform_fee, discount, total_amount, status, created_at
       FROM sessions
       WHERE patient_id = ?
       ORDER BY session_date ASC, session_time ASC, created_at DESC`,
      [req.auth.id]
    );

    res.json({ sessions });
  } catch (error) {
    console.error('List sessions error:', error);
    res.status(500).json({ message: 'Could not load sessions' });
  }
});

app.post('/api/sessions', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'patient') return res.status(403).json({ message: 'Invalid role' });

    const body = req.body || {};
    const sessionDate = String(body.date || '').trim();
    const sessionTime = String(body.time || '').trim();
    const therapistName = String(body.therapistName || '').trim();
    const therapistInitials = String(body.therapistInitials || '').trim();
    const therapistCity = String(body.therapistCity || '').trim();
    const format = ['video', 'audio', 'chat'].includes(body.type) ? body.type : 'video';
    const notes = String(body.notes || '').trim() || null;
    const baseFee = body.baseFee ? Number(body.baseFee) : null;
    const platformFee = body.svcFee ? Number(body.svcFee) : null;
    const totalAmount = body.total ? Number(body.total) : null;
    const status = body.status === 'confirmed' ? 'confirmed' : 'pending';

    if (!sessionDate || !sessionTime || !therapistName) {
      return res.status(400).json({ message: 'Missing booking details' });
    }

    // Resolve therapist_id from name if not provided
    const therapistIdRaw = body.therapistId ? Number(body.therapistId) : null;
    let therapistId = therapistIdRaw || null;
    if (!therapistId && therapistName) {
      const tRows = await query(
        `SELECT u.id FROM users u
         JOIN therapists t ON t.user_id = u.id
         WHERE CONCAT(u.first_name,' ',u.last_name) = ? OR CONCAT('Dr. ',u.first_name,' ',u.last_name) = ?
         LIMIT 1`,
        [therapistName, therapistName]
      );
      if (tRows.length) therapistId = tRows[0].id;
    }

    const result = await query(
      `INSERT INTO sessions
        (patient_id, therapist_id, therapist_name, therapist_initials, therapist_city, session_date, session_time, duration_minutes, format, notes, base_fee, platform_fee, total_amount, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        req.auth.id,
        therapistId,
        therapistName,
        therapistInitials || null,
        therapistCity || null,
        sessionDate,
        sessionTime,
        50,
        format,
        notes,
        baseFee,
        platformFee,
        totalAmount,
        status,
      ]
    );

    res.json({
      message: 'Session booked',
      session: {
        id: result.insertId,
        patient_id: req.auth.id,
        therapist_name: therapistName,
        therapist_initials: therapistInitials || null,
        therapist_city: therapistCity || null,
        session_date: sessionDate,
        session_time: sessionTime,
        duration_minutes: 50,
        format,
        notes,
        base_fee: baseFee,
        platform_fee: platformFee,
        total_amount: totalAmount,
        status,
      },
    });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ message: 'Could not save session' });
  }
});

app.post('/api/sessions/:id/confirm', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'patient') return res.status(403).json({ message: 'Invalid role' });

    await query(
      `UPDATE sessions
       SET status = 'confirmed'
       WHERE id = ? AND patient_id = ?`,
      [req.params.id, req.auth.id]
    );

    res.json({ message: 'Session confirmed' });
  } catch (error) {
    console.error('Confirm session error:', error);
    res.status(500).json({ message: 'Could not confirm session' });
  }
});


/* ── GET /api/therapist/sessions
   Returns all sessions for the logged-in therapist (by therapist_id).
   Includes patient info joined from users + patients tables.
──────────────────────────────────────────────────────────── */
app.get('/api/therapist/sessions', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'therapist') return res.status(403).json({ message: 'Invalid role' });

    const rows = await query(
      `SELECT
         s.id, s.session_date, s.session_time, s.duration_minutes,
         s.format, s.notes, s.base_fee, s.total_amount, s.status, s.created_at,
         u.first_name, u.last_name, u.email,
         p.city, p.primary_concern, p.symptoms, p.severity,
         p.preferred_language, p.preferred_gender, p.session_format, p.budget
       FROM sessions s
       JOIN users u ON u.id = s.patient_id
       LEFT JOIN patients p ON p.user_id = s.patient_id
       WHERE s.therapist_id = ?
          OR (s.therapist_id IS NULL AND s.therapist_name = CONCAT('Dr. ', ?, ' ', ?))
          OR (s.therapist_id IS NULL AND s.therapist_name = CONCAT(?, ' ', ?))
       ORDER BY s.created_at DESC`,
      [req.auth.id,
       req.auth.first_name, req.auth.last_name,
       req.auth.first_name, req.auth.last_name]
    );

    const sessions = rows.map(r => {
      const firstName = r.first_name || '';
      const lastName  = r.last_name  || '';
      const fullName  = `${firstName} ${lastName}`.trim();
      const initials  = (firstName[0] || '') + (lastName[0] || '');
      const symptoms  = parseJsonCol(r.symptoms, []);
      const budget    = r.budget || null;
      const timeAgo   = timeAgoStr(r.created_at);

      return {
        id:             String(r.id),
        name:           fullName,
        initials:       initials.toUpperCase(),
        email:          r.email,
        city:           r.city || '',
        primaryConcern: r.primary_concern || 'General',
        symptoms,
        severity:       r.severity || 'mild',
        severityPct:    r.severity === 'severe' ? 90 : r.severity === 'moderate' ? 60 : 35,
        severityClass:  r.severity === 'severe' ? 'sev-high' : r.severity === 'moderate' ? 'sev-mid' : 'sev-low',
        preferredFormat: r.session_format || r.format || 'Video',
        language:       r.preferred_language || 'Arabic',
        budget:         budget ? `${Number(budget).toLocaleString('fr-DZ')} DZD` : '—',
        sessionDate:    r.session_date,
        sessionTime:    r.session_time,
        format:         r.format,
        requestedAt:    timeAgo,
        status:         r.status,
        isNew:          (new Date() - new Date(r.created_at)) < 24 * 3600 * 1000,
      };
    });

    res.json({ sessions });
  } catch (error) {
    console.error('Therapist sessions error:', error);
    res.status(500).json({ message: 'Could not load sessions' });
  }
});

/* ── PATCH /api/sessions/:id/status
   Therapist accepts or declines a booking request.
──────────────────────────────────────────────────────────── */
app.patch('/api/sessions/:id/status', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'therapist') return res.status(403).json({ message: 'Invalid role' });

    const newStatus = req.body.status;
    if (!['confirmed', 'cancelled'].includes(newStatus)) {
      return res.status(400).json({ message: 'Invalid status. Use confirmed or cancelled.' });
    }

    const rows = await query(
      'SELECT id FROM sessions WHERE id = ? AND therapist_id = ?',
      [req.params.id, req.auth.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Session not found' });

    await query(
      'UPDATE sessions SET status = ? WHERE id = ?',
      [newStatus, req.params.id]
    );

    res.json({ message: `Session ${newStatus}` });
  } catch (error) {
    console.error('Update session status error:', error);
    res.status(500).json({ message: 'Could not update session' });
  }
});

/* helper: human-readable time ago */
function timeAgoStr(date) {
  const diff = Math.floor((Date.now() - new Date(date)) / 1000);
  if (diff < 3600)  return Math.floor(diff / 60) + 'm ago';
  if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
  if (diff < 172800) return 'Yesterday';
  return Math.floor(diff / 86400) + 'd ago';
}


/* ── GET /api/admin/verifications
   Returns all therapists with their verification status.
   Admin only.
──────────────────────────────────────────────────────────── */
app.get('/api/admin/verifications', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'admin') return res.status(403).json({ message: 'Admin only' });

    const rows = await query(
      `SELECT
         u.id, u.first_name, u.last_name, u.email, u.phone, u.created_at,
         t.primary_specialization, t.years_experience, t.bio,
         t.verification_status, t.submitted_at, t.rejection_reason
       FROM users u
       JOIN therapists t ON t.user_id = u.id
       ORDER BY t.submitted_at DESC`,
      []
    );

    const applications = rows.map(r => {
      const firstName = r.first_name || '';
      const lastName  = r.last_name  || '';
      return {
        id:           r.id,
        initials:     (firstName[0] || '') + (lastName[0] || ''),
        name:         `Dr. ${firstName} ${lastName}`.trim(),
        email:        r.email,
        phone:        r.phone || '',
        specialty:    r.primary_specialization || 'General',
        experience:   r.years_experience ? `${r.years_experience} years` : '—',
        bio:          r.bio || '',
        submitted:    r.submitted_at || r.created_at,
        status:       r.verification_status || 'pending',
        rejectionReason: r.rejection_reason || null,
      };
    });

    res.json({ applications });
  } catch (error) {
    console.error('Admin verifications error:', error);
    res.status(500).json({ message: 'Could not load verifications' });
  }
});

/* ── PATCH /api/admin/verifications/:id
   Approve or reject a therapist application.
   Admin only.
──────────────────────────────────────────────────────────── */
app.patch('/api/admin/verifications/:id', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'admin') return res.status(403).json({ message: 'Admin only' });

    const { status, rejectionReason } = req.body;
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ message: 'Status must be approved or rejected' });
    }

    const rows = await query(
      'SELECT user_id FROM therapists WHERE user_id = ?',
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ message: 'Therapist not found' });

    await query(
      `UPDATE therapists
       SET verification_status = ?,
           rejection_reason    = ?
       WHERE user_id = ?`,
      [status, rejectionReason || null, req.params.id]
    );

    res.json({ message: `Therapist ${status}` });
  } catch (error) {
    console.error('Update verification error:', error);
    res.status(500).json({ message: 'Could not update verification' });
  }
});


/* ── GET /api/therapists
   Public. Returns all approved therapists.
   Supports ?search= ?specialty= ?city= ?language=
──────────────────────────────────────────────────────────── */
app.get('/api/therapists', async (req, res) => {
  try {
    const { specialty, city, language, search } = req.query;

    const rows = await query(
      `SELECT
         u.id, u.first_name, u.last_name,
         t.primary_specialization, t.specialties, t.languages,
         t.years_experience, t.session_fee, t.bio,
         t.practice_address, t.available_days, t.verification_status,
         COALESCE(AVG(r.rating), 0)  AS avg_rating,
         COUNT(DISTINCT r.id)        AS review_count,
         COUNT(DISTINCT s.id)        AS session_count
       FROM users u
       JOIN therapists t ON t.user_id = u.id
       LEFT JOIN reviews r  ON r.therapist_id = u.id
       LEFT JOIN sessions s ON s.therapist_id = u.id AND s.status IN ('completed','confirmed')
       WHERE u.is_active = 1
         AND t.verification_status = 'approved'
       GROUP BY u.id, t.user_id`,
      []
    );

    let therapists = rows.map(row => {
      const specialties = parseJsonCol(row.specialties, []);
      const languages   = parseJsonCol(row.languages,   []);
      const firstName   = row.first_name || '';
      const lastName    = row.last_name  || '';

      return {
        id:           row.id,
        name:         `Dr. ${firstName} ${lastName}`.trim(),
        initials:     ((firstName[0] || '') + (lastName[0] || '')).toUpperCase(),
        title:        row.primary_specialization || 'Therapist',
        city:         extractCity(row.practice_address),
        experience:   row.years_experience || null,
        languages,
        specialties,
        fee:          row.session_fee || 0,
        rating:       row.avg_rating ? parseFloat(Number(row.avg_rating).toFixed(1)) : null,
        reviewCount:  Number(row.review_count),
        sessionCount: Number(row.session_count),
        available:    true,
        bio:          row.bio || '',
        availDays:    parseJsonCol(row.available_days, []),
      };
    });

    if (search) {
      const q = search.toLowerCase();
      therapists = therapists.filter(t =>
        t.name.toLowerCase().includes(q) ||
        t.specialties.some(s => s.toLowerCase().includes(q)) ||
        t.city.toLowerCase().includes(q)
      );
    }
    if (specialty) {
      const sp = specialty.toLowerCase();
      therapists = therapists.filter(t =>
        t.specialties.some(s => s.toLowerCase().includes(sp))
      );
    }
    if (city) {
      therapists = therapists.filter(t =>
        t.city.toLowerCase() === city.toLowerCase()
      );
    }
    if (language) {
      const lang = language.toLowerCase();
      therapists = therapists.filter(t =>
        t.languages.some(l => l.toLowerCase().includes(lang))
      );
    }

    res.json({ therapists });
  } catch (error) {
    console.error('List therapists error:', error.message, error.stack);
    return res.status(500).json({ message: 'Could not load therapists', error: error.message });
  }
});

/* ── GET /api/therapists/:id
   Returns a single approved therapist with reviews.
──────────────────────────────────────────────────────────── */
app.get('/api/therapists/:id', async (req, res) => {
  try {
    const rows = await query(
      `SELECT u.id, u.first_name, u.last_name,
              t.primary_specialization, t.specialties, t.languages,
              t.years_experience, t.session_fee, t.bio,
              t.practice_address, t.available_days, t.verification_status
       FROM users u
       JOIN therapists t ON t.user_id = u.id
       WHERE u.id = ? AND u.is_active = 1 AND t.verification_status = 'approved'`,
      [req.params.id]
    );

    if (!rows.length) return res.status(404).json({ message: 'Therapist not found' });

    const row       = rows[0];
    const firstName = row.first_name || '';
    const lastName  = row.last_name  || '';

    const ratingRow = await query(
      `SELECT COALESCE(AVG(rating),0) AS avg_rating, COUNT(*) AS review_count
       FROM reviews WHERE therapist_id = ?`,
      [row.id]
    );

    const reviews = await query(
      `SELECT r.rating, r.review AS text, u.first_name AS author
       FROM reviews r
       LEFT JOIN users u ON u.id = r.patient_id
       WHERE r.therapist_id = ?
       ORDER BY r.created_at DESC LIMIT 10`,
      [row.id]
    );

    res.json({
      therapist: {
        id:          row.id,
        name:        `Dr. ${firstName} ${lastName}`.trim(),
        initials:    ((firstName[0] || '') + (lastName[0] || '')).toUpperCase(),
        title:       row.primary_specialization || 'Therapist',
        city:        extractCity(row.practice_address),
        experience:  row.years_experience,
        languages:   parseJsonCol(row.languages, []),
        specialties: parseJsonCol(row.specialties, []),
        fee:         row.session_fee || 0,
        rating:      parseFloat(Number(ratingRow[0].avg_rating).toFixed(1)),
        reviewCount: Number(ratingRow[0].review_count),
        bio:         row.bio || '',
        reviews:     reviews.map(r => ({
          text:   r.text,
          author: r.author || 'Anonymous',
          rating: Number(r.rating),
        })),
      },
    });
  } catch (error) {
    console.error('Get therapist error:', error);
    res.status(500).json({ message: 'Could not load therapist' });
  }
});

/* shared helpers */
function parseJsonCol(val, fallback) {
  if (!val) return fallback;
  if (Array.isArray(val)) return val;
  try { return JSON.parse(val); } catch { return fallback; }
}

function extractCity(practiceAddress) {
  if (!practiceAddress) return 'Algeria';
  const parts = practiceAddress.split(',');
  return parts[parts.length - 1].trim() || practiceAddress.trim();
}


/* ── POST /api/therapist/subscribe
   Saves therapist subscription after payment.
──────────────────────────────────────────────────────────── */
app.post('/api/therapist/subscribe', authMiddleware, async (req, res) => {
  try {
    if (req.auth.role !== 'therapist') return res.status(403).json({ message: 'Therapist only' });
    const { plan, billing, price } = req.body;
    const months   = billing === 'yearly' ? 12 : 1;
    const expiresAt = new Date(Date.now() + months * 30 * 24 * 3600 * 1000);

    await query(
      `INSERT INTO therapist_subscriptions (therapist_id, plan, billing, price, status, started_at, expires_at)
       VALUES (?, ?, ?, ?, 'active', NOW(), ?)
       ON DUPLICATE KEY UPDATE plan=VALUES(plan), billing=VALUES(billing), price=VALUES(price),
       status='active', started_at=NOW(), expires_at=VALUES(expires_at)`,
      [req.auth.id, plan, billing, price, expiresAt]
    );
    res.json({ message: 'Subscription saved', nextUrl: 'therapistdashboard.html' });
  } catch (error) {
    console.error('Subscribe error:', error);
    res.status(500).json({ message: 'Could not save subscription' });
  }
});

app.get('/api/health', (req, res) => res.json({ ok: true }));

app.use((req, res) => {
  if (req.accepts('html')) return res.sendFile(path.join(ROOT, 'homepage.html'));
  res.status(404).json({ message: 'Not found' });
});

app.listen(PORT, () => {
  console.log(`RAHA server running on http://localhost:${PORT}`);
});