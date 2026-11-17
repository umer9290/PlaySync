const jwt = require('jsonwebtoken');
const pool = require('../db');

// checks that the request has a valid login token
// and that the account is still allowed to use the site
async function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({ message: 'Please log in first' });
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (err) {
    return res.status(401).json({ message: 'Session expired or invalid, please log in again' });
  }

  try {
    // read the account now, so a suspension works even if the token is still valid
    const result = await pool.query('SELECT id, role, status FROM users WHERE id = $1', [
      payload.id,
    ]);
    const user = result.rows[0];

    if (!user) {
      return res.status(401).json({ message: 'Session expired or invalid, please log in again' });
    }
    if (user.status === 'suspended') {
      return res.status(401).json({ message: 'Your account has been suspended' });
    }

    req.user = { id: user.id, role: user.role };
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Something went wrong on the server' });
  }
}

// only lets certain roles through, e.g. requireRole('owner')
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'You do not have permission to do this' });
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };