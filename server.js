require('dotenv').config();
const express = require('express');
const cors    = require('cors');
const pool    = require('./db');

const app = express();

// ── Middleware ──────────────────────────────────────────────
app.use(cors({
  origin: function(origin, callback) {
    // Allow all origins (mobile apps, any Vercel URL, localhost)
    callback(null, true);
  },
  methods: ['GET','POST','PUT','DELETE','OPTIONS'],
  credentials: true
}));
app.use(express.json());

// ── Health ──────────────────────────────────────────────────
app.get('/', (req, res) => {
  res.json({ success: true, message: 'GymFreck Backend Running 🚀' });
});

// ── Create all tables on startup ────────────────────────────
async function initTables() {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS "usersG" (
        id          SERIAL PRIMARY KEY,
        full_name   VARCHAR(255) NOT NULL,
        email       VARCHAR(255) UNIQUE NOT NULL,
        password    VARCHAR(255) NOT NULL,
        age         INT,
        gender      VARCHAR(20),
        height      FLOAT,
        weight      FLOAT,
        fitness_goal VARCHAR(100),
        diet_preference VARCHAR(50),
        created_at  TIMESTAMP DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS bmi_history (
        id          SERIAL PRIMARY KEY,
        email       VARCHAR(255),
        bmi         FLOAT,
        category    VARCHAR(50),
        recorded_at TIMESTAMP DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS water_tracker (
        id          SERIAL PRIMARY KEY,
        email       VARCHAR(255),
        amount_ml   INT,
        recorded_at TIMESTAMP DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS sleep_tracker (
        id          SERIAL PRIMARY KEY,
        email       VARCHAR(255),
        hours       FLOAT,
        quality     VARCHAR(20),
        recorded_at TIMESTAMP DEFAULT NOW()
      );
      CREATE TABLE IF NOT EXISTS weight_history (
        id          SERIAL PRIMARY KEY,
        email       VARCHAR(255),
        weight      FLOAT,
        recorded_at TIMESTAMP DEFAULT NOW()
      );
    `);
    console.log('✅ All tables ready');
  } catch (err) {
    console.error('❌ Table init error:', err.message);
  }
}
initTables();

// ══════════════════════════════════════════════════════════════
// REGISTER
// ══════════════════════════════════════════════════════════════
app.post('/users', async (req, res) => {
  try {
    const { full_name, email, password, age, gender, height, weight } = req.body;

    if (!full_name || !email || !password)
      return res.status(400).json({ success: false, message: 'Please fill all required fields.' });

    const existing = await pool.query('SELECT id FROM "usersG" WHERE email=$1', [email.toLowerCase()]);
    if (existing.rows.length > 0)
      return res.status(409).json({ success: false, message: 'Email already exists.' });

    await pool.query(
      `INSERT INTO "usersG" (full_name,email,password,age,gender,height,weight)
       VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [full_name, email.toLowerCase(), password, age, gender, height, weight]
    );
    return res.status(201).json({ success: true, message: 'User Saved Successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// LOGIN
// ══════════════════════════════════════════════════════════════
app.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const result = await pool.query(
      `SELECT id,full_name,email,age,gender,height,weight,fitness_goal,diet_preference,created_at
       FROM "usersG" WHERE email=$1 AND password=$2 LIMIT 1`,
      [email.toLowerCase(), password]
    );
    if (result.rows.length === 0)
      return res.status(401).json({ success: false, message: 'Invalid Email or Password' });

    return res.json({ success: true, message: 'Login Successful', user: result.rows[0] });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// UPDATE FITNESS GOAL
// ══════════════════════════════════════════════════════════════
app.put('/users/goal', async (req, res) => {
  try {
    const { email, fitness_goal } = req.body;
    if (!email || !fitness_goal)
      return res.status(400).json({ success: false, message: 'Email and Goal are required.' });

    await pool.query('UPDATE "usersG" SET fitness_goal=$1 WHERE email=$2', [fitness_goal, email.toLowerCase()]);
    return res.json({ success: true, message: 'Fitness Goal Updated Successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// UPDATE PROFILE
// ══════════════════════════════════════════════════════════════
app.put('/users/profile', async (req, res) => {
  try {
    const { email, full_name, age, gender, height, weight, diet_preference } = req.body;
    if (!email) return res.status(400).json({ success: false, message: 'Email is required.' });

    await pool.query(
      `UPDATE "usersG" SET full_name=$1,age=$2,gender=$3,height=$4,weight=$5,diet_preference=$6 WHERE email=$7`,
      [full_name, age, gender, height, weight, diet_preference, email.toLowerCase()]
    );
    return res.json({ success: true, message: 'Profile Updated Successfully' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// BMI
// ══════════════════════════════════════════════════════════════
app.post('/bmi', async (req, res) => {
  try {
    const { email, bmi, category } = req.body;
    await pool.query('INSERT INTO bmi_history(email,bmi,category) VALUES($1,$2,$3)', [email, bmi, category]);
    return res.json({ success: true, message: 'BMI saved.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/bmi/:email', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM bmi_history WHERE email=$1 ORDER BY recorded_at DESC LIMIT 10',
      [req.params.email]
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// WATER TRACKER
// ══════════════════════════════════════════════════════════════
app.post('/water', async (req, res) => {
  try {
    const { email, amount_ml } = req.body;
    const today = new Date().toISOString().split('T')[0];

    const existing = await pool.query(
      `SELECT id, amount_ml FROM water_tracker WHERE email=$1 AND recorded_at::date=$2`,
      [email, today]
    );

    if (existing.rows.length > 0) {
      const newAmt = existing.rows[0].amount_ml + amount_ml;
      await pool.query('UPDATE water_tracker SET amount_ml=$1 WHERE id=$2', [newAmt, existing.rows[0].id]);
    } else {
      await pool.query('INSERT INTO water_tracker(email,amount_ml) VALUES($1,$2)', [email, amount_ml]);
    }
    return res.json({ success: true, message: 'Water logged.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/water/:email', async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    const result = await pool.query(
      `SELECT amount_ml FROM water_tracker WHERE email=$1 AND recorded_at::date=$2`,
      [req.params.email, today]
    );
    return res.json({ success: true, today_ml: result.rows[0]?.amount_ml || 0 });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// SLEEP TRACKER
// ══════════════════════════════════════════════════════════════
app.post('/sleep', async (req, res) => {
  try {
    const { email, hours, quality } = req.body;
    await pool.query('INSERT INTO sleep_tracker(email,hours,quality) VALUES($1,$2,$3)', [email, hours, quality]);
    return res.json({ success: true, message: 'Sleep logged.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/sleep/:email', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM sleep_tracker WHERE email=$1 ORDER BY recorded_at DESC LIMIT 7',
      [req.params.email]
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ══════════════════════════════════════════════════════════════
// WEIGHT PROGRESS
// ══════════════════════════════════════════════════════════════
app.post('/progress/weight', async (req, res) => {
  try {
    const { email, weight } = req.body;
    await pool.query('INSERT INTO weight_history(email,weight) VALUES($1,$2)', [email, weight]);
    return res.json({ success: true, message: 'Weight saved.' });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

app.get('/progress/weight/:email', async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT * FROM weight_history WHERE email=$1 ORDER BY recorded_at DESC LIMIT 10',
      [req.params.email]
    );
    return res.json({ success: true, data: result.rows });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message });
  }
});

// ── Keep-alive ping (prevents Render free tier sleep) ──────
app.get('/ping', (req, res) => res.json({ status: 'alive' }));

// ── Start server ────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 GymFreck backend running on port ${PORT}`);
  // Self-ping every 14 minutes to prevent Render sleep
  setInterval(() => {
    const https = require('https');
    https.get('https://gymfreck-backend.onrender.com/ping', () => {}).on('error', () => {});
  }, 14 * 60 * 1000);
});
