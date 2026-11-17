// creates an admin account directly in the database
// run from the server folder: node scripts/createAdmin.js "Full Name" email password
require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../db');
const { checkPassword } = require('../utils/passwordPolicy');

async function main() {
  const fullName = process.argv[2];
  const email = process.argv[3];
  const password = process.argv[4];

  if (!fullName || !email || !password) {
    console.log('Usage: node scripts/createAdmin.js "Full Name" email password');
    return;
  }

  // same password rules as normal registration
  const problem = checkPassword(password, email.trim());
  if (problem && problem.length > 0) {
    console.log('Password not accepted: ' + [].concat(problem).join(', '));
    return;
  }

  const hash = await bcrypt.hash(password, 10);
  try {
    const result = await pool.query(
      "INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, 'admin') RETURNING id, email, role",
      [fullName.trim(), email.trim(), hash]
    );
    console.log('Admin created:', result.rows[0]);
  } catch (err) {
    if (err.code === '23505') {
      console.log('That email is already registered');
    } else {
      console.log('Could not create the admin:', err.message);
    }
  }
}

main().finally(() => pool.end());