const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');

const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const { checkPassword } = require('../utils/passwordPolicy');
const { checkPhone } = require('../utils/phoneCheck');

function makeToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: '8h' }
  );
}

router.post('/register', async (req, res) => {
  const { fullName, email, password, role, phone } = req.body;

  if (!fullName || !email || !password || !role) {
    return res.status(400).json({ message: 'All fields are required' });
  }
  if (!['player', 'owner'].includes(role)) {
    return res.status(400).json({ message: 'Role must be player or owner' });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ message: 'Enter a valid email address' });
  }
  const passwordError = checkPassword(password, email.trim());
  if (passwordError) {
    return res.status(400).json({ message: passwordError });
  }
  const { error: phoneError, value: cleanPhone } = checkPhone(phone);
  if (phoneError) {
    return res.status(400).json({ message: phoneError });
}

  try {
    const hash = await bcrypt.hash(password, 10);
    const result = await pool.query(
      `INSERT INTO users (full_name, email, password_hash, role, phone)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, full_name, email, role, phone`,
      [fullName.trim(), email.trim(), hash, role, cleanPhone]
    );
    const user = result.rows[0];
    res.status(201).json({ token: makeToken(user), user });
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ message: 'Email already registered' });
    }
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

router.post('/login', async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ message: 'Email and password are required' });
  }

  try {
    const result = await pool.query(
      'SELECT * FROM users WHERE LOWER(email) = LOWER($1)',
      [email.trim()]
    );
    const user = result.rows[0];
    const passwordOk = user && (await bcrypt.compare(password, user.password_hash));

    // same message for wrong email and wrong password
    if (!passwordOk) {
      return res.status(401).json({ message: 'Incorrect email or password' });
    }
    if (user.status !== 'active') {
      return res.status(403).json({ message: 'This account is suspended' });
    }

    res.json({
      token: makeToken(user),
      user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role, phone: user.phone },
    });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});


// returns the currently logged-in user (needs a valid token)
router.get('/me', requireAuth, async (req, res) => {
  try {
    const result = await pool.query(
        'SELECT id, full_name, email, role, phone FROM users WHERE id = $1',
      [req.user.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'User not found' });
    }
    res.json({ user: result.rows[0] });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ message: 'Something went wrong' });
  }
});

module.exports = router;