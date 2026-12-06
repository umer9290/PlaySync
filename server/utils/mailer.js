const nodemailer = require('nodemailer');

// the Gmail login comes from server/.env, never from the code
const user = process.env.EMAIL_USER;
const pass = process.env.EMAIL_PASS;

const transporter =
  user && pass ? nodemailer.createTransport({ service: 'gmail', auth: { user, pass } }) : null;

// sends one plain text email, and never throws
// nothing is sent while the tests run, or if Gmail is not set up
async function sendEmail(to, subject, text) {
  if (!transporter || process.env.NODE_ENV === 'test') return false;
  try {
    await transporter.sendMail({ from: '"PlaySync" <' + user + '>', to, subject, text });
    return true;
  } catch (err) {
    console.error('Email problem:', err.message);
    return false;
  }
}

module.exports = { sendEmail };