// ===== PART 1: setup =====
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3000;
const SECRET = process.env.JWT_SECRET || 'mysecretkey123';

app.use(cors());
// photos are sent as text, so we allow bigger requests
app.use(express.json({ limit: '3mb' }));
// show the frontend folder in the browser
app.use(express.static(path.join(__dirname, '..', 'frontend')));


// ===== PART 2: database (PostgreSQL) =====
let pool;
if (process.env.DATABASE_URL) {
  const { Pool } = require('pg');
  const isLocal = /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL);

  // hosted databases add ?sslmode=require to the link. We set ssl ourselves below
  let connectionString = process.env.DATABASE_URL;
  try {
    const link = new URL(connectionString);
    link.searchParams.delete('sslmode');
    link.searchParams.delete('channel_binding');
    connectionString = link.toString();
  } catch (err) {
    // if the link looks odd, use it as it is
  }

  pool = new Pool({
    connectionString: connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false }
  });
  console.log('Using the PostgreSQL database from DATABASE_URL');
} else {
  // no database given: use a temporary one in memory so the app still runs on your laptop
  const { newDb } = require('pg-mem');
  const { Pool } = newDb().adapters.createPg();
  pool = new Pool();
  console.log('WARNING: no DATABASE_URL set. Using a temporary database in memory.');
  console.log('Everything is lost when the server stops. Set DATABASE_URL to keep your data.');
}

// run one sql query and give back the rows
async function query(sql, values) {
  const result = await pool.query(sql, values || []);
  return result.rows;
}

// staff from the hostel duty chart (used for "assign to")
const STAFF = [
  ['Ajay Mishra', 'Supervisor', 'supervisor', '', '8738974514'],
  ['Ramesh Kumar', 'Electrician', 'electrician', '11:00 PM - 7:30 PM', '9721904075'],
  ['Pankaj Baudh', 'Electrician', 'electrician', '09:00 AM - 5:30 PM', '8303193418'],
  ['Balram', 'Electrician', 'electrician', '8:00 PM - 6:00 AM', '6392005500'],
  ['Shubham Kumar', 'Carpenter', 'carpenter', '', '9140119267'],
  ['Vinod Maurya', 'Plumber', 'plumber', '', '9506799206'],
  ['Mohd. Saajid', 'Plumber', 'plumber', '', '9616954311'],
  ['Ram Kumar Yadav', 'RO Operator', 'ro', '', '9598990836'],
  ['Rajesh Pandey', 'Generator Operator', 'generator', '', '7607213994'],
  ['Sudhir Gaud', 'Ambulance Driver', 'ambulance', '06:00 PM - 06:00 AM', '9795414438'],
  ['Mohd. Nasim', 'Ambulance Driver', 'ambulance', '10:00 AM - 05:00 PM', '9519815422'],
  ['Amit Kumar Sharma', 'Compounder (Health Centre)', 'health', '', '9170488664'],
  ['Vijay Singh Yadav', 'Medical Attendant (Health Centre)', 'health', '', '9305434738'],
  ['Janmejaya Singh', 'Compounder (Health Centre)', 'health', '', '6391195716']
];

// creates the tables the first time, and adds the warden and staff
async function setupDatabase() {
  await query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    role TEXT NOT NULL,
    block TEXT,
    room TEXT
  )`);

  await query(`CREATE TABLE IF NOT EXISTS staff (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    post TEXT NOT NULL,
    kind TEXT NOT NULL,
    shift TEXT,
    phone TEXT NOT NULL
  )`);

  await query(`CREATE TABLE IF NOT EXISTS complaints (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id),
    student_name TEXT NOT NULL,
    block TEXT,
    room TEXT,
    description TEXT NOT NULL,
    category TEXT NOT NULL,
    priority TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'Pending',
    remark TEXT NOT NULL DEFAULT '',
    rating INTEGER,
    photo TEXT,
    assigned_to INTEGER REFERENCES staff(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    resolved_at TIMESTAMPTZ
  )`);

  await query(`CREATE TABLE IF NOT EXISTS announcements (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    body TEXT NOT NULL,
    important BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  )`);

  const admins = await query("SELECT id FROM users WHERE role = 'admin'");
  if (admins.length === 0) {
    const adminPassword = process.env.ADMIN_PASSWORD || 'admin123';
    await query(
      'INSERT INTO users (name, email, password, role) VALUES ($1, $2, $3, $4)',
      ['Warden', 'admin@hostel.com', bcrypt.hashSync(adminPassword, 8), 'admin']
    );
  }

  const staffRows = await query('SELECT id FROM staff');
  if (staffRows.length === 0) {
    for (let i = 0; i < STAFF.length; i++) {
      await query('INSERT INTO staff (name, post, kind, shift, phone) VALUES ($1, $2, $3, $4, $5)', STAFF[i]);
    }
  }
}

// if something goes wrong inside a route, send a clean error instead of crashing
function safe(handler) {
  return function (req, res) {
    Promise.resolve(handler(req, res)).catch(function (err) {
      console.log('Server error:', err.message);
      res.status(500).json({ error: 'Something went wrong on the server' });
    });
  };
}


// ===== PART 3: login and register =====
// checks the token. If role is given, only that role can enter.
function checkLogin(role) {
  return function (req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.split(' ')[1];

    try {
      req.user = jwt.verify(token, SECRET);
    } catch (err) {
      return res.status(401).json({ error: 'Please log in again' });
    }

    if (role && req.user.role !== role) {
      return res.status(403).json({ error: 'Not allowed' });
    }
    next();
  };
}

function makeToken(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET, { expiresIn: '7d' });
}

// do not send the password back to the browser
function userInfo(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    block: user.block,
    room: user.room
  };
}

app.post('/api/register', safe(async function (req, res) {
  const body = req.body || {};
  const name = body.name;
  const password = body.password;
  const block = body.block;
  const room = body.room;
  let email = body.email;

  if (!name || !email || !password || !block || !room) {
    return res.status(400).json({ error: 'Fill in all fields' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  email = email.toLowerCase();
  const existing = await query('SELECT id FROM users WHERE email = $1', [email]);
  if (existing.length > 0) {
    return res.status(400).json({ error: 'Email already registered' });
  }

  const rows = await query(
    'INSERT INTO users (name, email, password, role, block, room) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *',
    [name, email, bcrypt.hashSync(password, 8), 'student', block, room]
  );
  const user = rows[0];
  res.json({ token: makeToken(user), user: userInfo(user) });
}));

app.post('/api/login', safe(async function (req, res) {
  const body = req.body || {};
  const email = (body.email || '').toLowerCase();
  const password = body.password || '';

  const rows = await query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];

  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.status(400).json({ error: 'Wrong email or password' });
  }
  res.json({ token: makeToken(user), user: userInfo(user) });
}));

// ===== FORGOT PASSWORD (EMAIL OTP) =====
const resetOtps = {};

const mailer = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  }
});

app.post('/api/forgot-password', safe(async function (req, res) {
  const email = ((req.body || {}).email || '').toLowerCase().trim();
  if (!email) {
    return res.status(400).json({ error: 'Please enter your email' });
  }

  const rows = await query('SELECT id, name FROM users WHERE email = $1', [email]);
  if (rows.length === 0) {
    return res.status(400).json({ error: 'No account found with this email' });
  }

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  resetOtps[email] = {
    otp: otp,
    expiresAt: Date.now() + 10 * 60 * 1000
  };

  await mailer.sendMail({
    from: process.env.EMAIL_USER,
    to: email,
    subject: 'Password Reset OTP - Hostel & Mess Complaints',
    text: 'Hi ' + rows[0].name + ',\n\nYour OTP to reset your password is: ' + otp + '\nThis code is valid for 10 minutes.'
  });

  res.json({ message: 'OTP sent to your email' });
}));

app.post('/api/reset-password', safe(async function (req, res) {
  const body = req.body || {};
  const email = (body.email || '').toLowerCase().trim();
  const otp = String(body.otp || '').trim();
  const newPassword = body.newPassword || '';

  if (!email || !otp || !newPassword) {
    return res.status(400).json({ error: 'Fill in all fields' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const record = resetOtps[email];
  if (!record || record.otp !== otp) {
    return res.status(400).json({ error: 'Invalid OTP' });
  }
  if (Date.now() > record.expiresAt) {
    delete resetOtps[email];
    return res.status(400).json({ error: 'OTP expired. Please request a new one' });
  }

  await query(
    'UPDATE users SET password = $1 WHERE email = $2',
    [bcrypt.hashSync(newPassword, 8), email]
  );
  delete resetOtps[email];

  res.json({ message: 'Password updated! You can now log in.' });
}));


// ===== PART 4: AI part (category and priority) =====
const CATEGORIES = ['Mess Food', 'Water', 'Electricity', 'Cleanliness', 'WiFi', 'Maintenance', 'Other'];

const KEYWORDS = {
  'Mess Food': ['food', 'mess', 'meal', 'dinner', 'lunch', 'breakfast', 'roti', 'rice', 'dal', 'stale', 'paneer', 'panir', 'sabzi', 'sabji', 'chapati', 'curry', 'chai', 'milk', 'egg', 'curd', 'taste', 'canteen', 'kitchen', 'oily', 'undercooked'],
  'Water': ['water', 'tap', 'geyser', 'leak'],
  'Electricity': ['light', 'fan', 'power', 'electric', 'socket', 'switch', 'bulb'],
  'Cleanliness': ['clean', 'dirty', 'garbage', 'washroom', 'toilet', 'smell', 'dustbin', 'cockroach'],
  'WiFi': ['wifi', 'wi-fi', 'internet', 'network'],
  'Maintenance': ['door', 'window', 'bed', 'broken', 'repair', 'lock', 'cupboard']
};

const URGENT = ['no water', 'no electricity', 'power cut', 'fire', 'sparking', 'short circuit', 'food poisoning', 'sick', 'unsafe', 'since morning', 'days'];

function guessWithKeywords(text) {
  text = text.toLowerCase();
  let category = 'Other';
  let best = 0;

  for (const cat in KEYWORDS) {
    let score = 0;
    for (let i = 0; i < KEYWORDS[cat].length; i++) {
      if (text.indexOf(KEYWORDS[cat][i]) !== -1) {
        score++;
      }
    }
    if (score > best) {
      best = score;
      category = cat;
    }
  }

  let priority = 'Low';
  if (text.length > 100) priority = 'Medium';
  for (let j = 0; j < URGENT.length; j++) {
    if (text.indexOf(URGENT[j]) !== -1) {
      priority = 'High';
    }
  }

  return { category: category, priority: priority };
}

async function askClaude(prompt, maxTokens) {
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': process.env.ANTHROPIC_API_KEY,
      'anthropic-version': '2023-06-01'
    },
    body: JSON.stringify({
      model: 'claude-haiku-5-5',
      max_tokens: maxTokens,
      messages: [{ role: 'user', content: prompt }]
    })
  });
  const data = await response.json();
  if (!data.content) {
    throw new Error(JSON.stringify(data));
  }
  return data.content[0].text;
}

async function guessCategory(text) {
  if (process.env.ANTHROPIC_API_KEY) {
    try {
      const answer = await askClaude(
        'Classify this hostel complaint. Reply with ONLY json like {"category":"Water","priority":"High"}. ' +
        'category must be one of: ' + CATEGORIES.join(', ') + '. ' +
        'priority must be High, Medium or Low (High = affects health or safety, or lasted several days). ' +
        'Complaint: ' + text, 100);
      const result = JSON.parse(answer.replace(/```json|```/g, '').trim());
      if (CATEGORIES.indexOf(result.category) !== -1 && ['High', 'Medium', 'Low'].indexOf(result.priority) !== -1) {
        return result;
      }
    } catch (err) {
      console.log('AI did not work, using keywords instead:', err.message);
    }
  }
  return guessWithKeywords(text);
}


// ===== PART 5: complaints =====
const COMPLAINT_SELECT = `SELECT c.id, c.user_id AS "userId", c.student_name AS "studentName",
  c.block, c.room, c.description, c.category, c.priority, c.status, c.remark, c.rating,
  (c.photo IS NOT NULL) AS "hasPhoto",
  c.assigned_to AS "assignedTo", s.name AS "assignedName", s.post AS "assignedPost", s.phone AS "assignedPhone",
  c.created_at AS "createdAt", c.resolved_at AS "resolvedAt"
  FROM complaints c LEFT JOIN staff s ON s.id = c.assigned_to`;

async function getComplaint(id) {
  const rows = await query(COMPLAINT_SELECT + ' WHERE c.id = $1', [id]);
  return rows[0];
}

app.post('/api/complaints', checkLogin('student'), safe(async function (req, res) {
  const body = req.body || {};
  const description = body.description;

  if (!description || description.trim().length < 10) {
    return res.status(400).json({ error: 'Describe the problem in at least 10 characters' });
  }

  let photo = null;
  if (body.photo) {
    if (typeof body.photo !== 'string' || !/^data:image\/(jpeg|png|webp);base64,/.test(body.photo)) {
      return res.status(400).json({ error: 'Photo must be a JPEG, PNG or WebP picture' });
    }
    if (body.photo.length > 2000000) {
      return res.status(400).json({ error: 'Photo is too big. Please choose a smaller one' });
    }
    photo = body.photo;
  }

  const students = await query('SELECT * FROM users WHERE id = $1', [req.user.id]);
  if (students.length === 0) {
    return res.status(401).json({ error: 'Please log in again' });
  }
  const student = students[0];

  const guess = await guessCategory(description);
  let category = guess.category;
  if (body.category && CATEGORIES.indexOf(body.category) !== -1) {
    category = body.category;
  }

  const rows = await query(
    `INSERT INTO complaints (user_id, student_name, block, room, description, category, priority, photo)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
    [student.id, student.name, student.block, student.room, description.trim(), category, guess.priority, photo]
  );

  res.json(await getComplaint(rows[0].id));
}));

app.get('/api/complaints', checkLogin(), safe(async function (req, res) {
  let rows;
  if (req.user.role === 'admin') {
    rows = await query(COMPLAINT_SELECT + ' ORDER BY c.id DESC');
  } else {
    rows = await query(COMPLAINT_SELECT + ' WHERE c.user_id = $1 ORDER BY c.id DESC', [req.user.id]);
  }
  res.json(rows);
}));

app.get('/api/complaints/:id/photo', checkLogin(), safe(async function (req, res) {
  const id = Number(req.params.id);
  const rows = await query('SELECT user_id, photo FROM complaints WHERE id = $1', [id]);
  const row = rows[0];

  if (!row || !row.photo || (req.user.role !== 'admin' && row.user_id !== req.user.id)) {
    return res.status(404).json({ error: 'Photo not found' });
  }
  res.json({ photo: row.photo });
}));

app.patch('/api/complaints/:id', checkLogin('admin'), safe(async function (req, res) {
  const id = Number(req.params.id);
  const body = req.body || {};

  const rows = await query('SELECT status, remark, assigned_to, resolved_at FROM complaints WHERE id = $1', [id]);
  const current = rows[0];
  if (!current) {
    return res.status(404).json({ error: 'Complaint not found' });
  }

  let status = current.status;
  if (body.status) {
    if (['Pending', 'In Progress', 'Resolved'].indexOf(body.status) === -1) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    status = body.status;
  }

  let remark = current.remark;
  if (body.remark !== undefined) {
    remark = String(body.remark).slice(0, 500);
  }

  let assignedTo = current.assigned_to;
  if (body.assignedTo !== undefined) {
    if (body.assignedTo === '' || body.assignedTo === null) {
      assignedTo = null;
    } else {
      const staffRows = await query('SELECT id FROM staff WHERE id = $1', [Number(body.assignedTo)]);
      if (staffRows.length === 0) {
        return res.status(400).json({ error: 'Staff member not found' });
      }
      assignedTo = staffRows[0].id;
    }
  }

  if (assignedTo && assignedTo !== current.assigned_to && status === 'Pending') {
    status = 'In Progress';
  }

  let resolvedAt = null;
  if (status === 'Resolved') {
    resolvedAt = current.resolved_at || new Date();
  }

  await query(
    'UPDATE complaints SET status = $1, remark = $2, assigned_to = $3, resolved_at = $4 WHERE id = $5',
    [status, remark, assignedTo, resolvedAt, id]
  );
  res.json(await getComplaint(id));
}));

app.post('/api/complaints/:id/feedback', checkLogin('student'), safe(async function (req, res) {
  const id = Number(req.params.id);
  const rating = Number((req.body || {}).rating);

  const rows = await query('SELECT status FROM complaints WHERE id = $1 AND user_id = $2', [id, req.user.id]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Complaint not found' });
  }
  if (rows[0].status !== 'Resolved') {
    return res.status(400).json({ error: 'You can rate a complaint once it is resolved' });
  }
  if (!(rating >= 1 && rating <= 5)) {
    return res.status(400).json({ error: 'Rating must be 1 to 5' });
  }

  await query('UPDATE complaints SET rating = $1 WHERE id = $2', [Math.round(rating), id]);
  res.json(await getComplaint(id));
}));


// ===== PART 6: staff and announcements =====
app.get('/api/staff', checkLogin('admin'), safe(async function (req, res) {
  const rows = await query(
    "SELECT id, name, post, kind, shift, phone FROM staff WHERE kind NOT IN ('ambulance', 'health') ORDER BY id"
  );
  res.json(rows);
}));

const ANNOUNCEMENT_SELECT = 'SELECT id, title, body, important, created_at AS "createdAt" FROM announcements';

app.get('/api/announcements', checkLogin(), safe(async function (req, res) {
  res.json(await query(ANNOUNCEMENT_SELECT + ' ORDER BY id DESC LIMIT 20'));
}));

app.post('/api/announcements', checkLogin('admin'), safe(async function (req, res) {
  const body = req.body || {};
  const title = (body.title || '').trim();
  const message = (body.body || '').trim();

  if (title.length < 3 || message.length < 3) {
    return res.status(400).json({ error: 'Write a title and a message' });
  }
  if (title.length > 100 || message.length > 1000) {
    return res.status(400).json({ error: 'Title can be 100 letters and the message 1000 letters' });
  }

  const rows = await query(
    'INSERT INTO announcements (title, body, important) VALUES ($1, $2, $3) RETURNING id, title, body, important, created_at AS "createdAt"',
    [title, message, body.important === true]
  );
  res.json(rows[0]);
}));

app.delete('/api/announcements/:id', checkLogin('admin'), safe(async function (req, res) {
  const rows = await query('DELETE FROM announcements WHERE id = $1 RETURNING id', [Number(req.params.id)]);
  if (rows.length === 0) {
    return res.status(404).json({ error: 'Announcement not found' });
  }
  res.json({ deleted: true });
}));


// ===== PART 7: warden dashboard (numbers and summary) =====
const ONE_HOUR = 60 * 60 * 1000;

app.get('/api/stats', checkLogin('admin'), safe(async function (req, res) {
  const complaints = await query('SELECT category, status, created_at, resolved_at FROM complaints');
  const byCategory = {};
  const byStatus = { 'Pending': 0, 'In Progress': 0, 'Resolved': 0 };
  let overdue = 0;
  let totalHours = 0;
  let resolvedCount = 0;

  for (let i = 0; i < complaints.length; i++) {
    const c = complaints[i];

    byCategory[c.category] = (byCategory[c.category] || 0) + 1;
    byStatus[c.status]++;

    if (c.resolved_at) {
      totalHours += (new Date(c.resolved_at) - new Date(c.created_at)) / ONE_HOUR;
      resolvedCount++;
    } else if (Date.now() - new Date(c.created_at) > 48 * ONE_HOUR) {
      overdue++;
    }
  }

  let average = 0;
  if (resolvedCount > 0) {
    average = Number((totalHours / resolvedCount).toFixed(1));
  }

  res.json({
    total: complaints.length,
    byCategory: byCategory,
    byStatus: byStatus,
    overdue: overdue,
    avgResolutionHours: average
  });
}));

app.get('/api/summary', checkLogin('admin'), safe(async function (req, res) {
  const all = await query('SELECT category, priority, block, description, created_at FROM complaints');

  const recent = [];
  for (let i = 0; i < all.length; i++) {
    if (Date.now() - new Date(all[i].created_at) < 7 * 24 * ONE_HOUR) {
      recent.push(all[i]);
    }
  }

  if (recent.length === 0) {
    return res.json({ summary: 'No complaints in the last 7 days.' });
  }

  if (process.env.ANTHROPIC_API_KEY) {
    try {
      let lines = '';
      for (let j = 0; j < recent.length; j++) {
        lines += '- [' + recent[j].category + '/' + recent[j].priority + '] Block ' +
                 recent[j].block + ': ' + recent[j].description + '\n';
      }
      const text = await askClaude(
        'You are helping a hostel warden. Summarise these complaints from the last 7 days in under 120 words: ' +
        'top issues, which blocks are affected and what to fix first.\n' + lines, 400);
      return res.json({ summary: text });
    } catch (err) {
      console.log('AI summary did not work:', err.message);
    }
  }

  const counts = {};
  let high = 0;
  for (let k = 0; k < recent.length; k++) {
    counts[recent[k].category] = (counts[recent[k].category] || 0) + 1;
    if (recent[k].priority === 'High') high++;
  }
  let top = '';
  for (const cat in counts) {
    top += cat + ' (' + counts[cat] + '), ';
  }
  res.json({
    summary: recent.length + ' complaints this week. Most common: ' + top + high + ' marked high priority.'
  });
}));


// ===== PART 8: start the server =====
setupDatabase().then(function () {
  app.listen(PORT, function () {
    console.log('Server running at http://localhost:' + PORT);
  });
}).catch(function (err) {
  console.log('Could not set up the database:', err.message);
  process.exit(1);
});