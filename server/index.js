require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./db');
const authRoutes = require('./routes/auth');
const facilityRoutes = require('./routes/facilities');
const slotRoutes = require('./routes/slots');
const adminRoutes = require('./routes/admin');
const searchRoutes = require('./routes/search');
const bookingRoutes = require('./routes/bookings');
const notificationRoutes = require('./routes/notifications');
const reviewRoutes = require('./routes/reviews');
const matchRoutes = require('./routes/matches');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);
app.use('/api/facilities/:facilityId/slots', slotRoutes);
app.use('/api/facilities', facilityRoutes);
// demo photos (seed-...) are served from the repo, so they are still there after the online server restarts
app.use('/uploads', (req, res, next) => {
  if (!req.path.startsWith('/seed-')) return next();
  const name = req.path.slice('/seed-'.length);
  res.sendFile(name, { root: path.join(__dirname, 'scripts', 'seed-photos') }, (err) => {
    if (err) next();
  });
});
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use('/api/admin', adminRoutes);
app.use('/api/search', searchRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/matches', matchRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'PlaySync server is running!' });
});

app.get('/api/db-check', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW() AS time');
    res.json({ status: 'ok', time: result.rows[0].time });
  } catch (err) {
    console.error(err.message);
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});

// only start listening when run directly, so tests can import app without starting it
if (require.main === module) {
  app.listen(PORT, () => {
    console.log('Server running on http://localhost:' + PORT);
  });
}

module.exports = app;