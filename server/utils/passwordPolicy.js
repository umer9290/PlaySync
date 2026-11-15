// password rules from NFR-014 in the SRS
const commonPasswords = [
  'password1', 'password12', 'password123', 'passw0rd', 'p@ssw0rd',
  'qwerty123', 'qwerty1234', 'iloveyou1', 'abc12345', 'abcd1234',
  'welcome1', 'welcome123', 'admin123', 'letmein123', 'football1',
  'monkey123', 'dragon123', 'pakistan1', 'pakistan123', 'karachi123',
];

// returns an error message, or null if the password is fine
function checkPassword(password, email) {
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required';
  }
  if (password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters';
  }
  if (!/[A-Za-z]/.test(password)) {
    return 'Password must include at least one letter';
  }
  if (!/\d/.test(password)) {
    return 'Password must include at least one number';
  }
  if (email && password.toLowerCase() === String(email).toLowerCase()) {
    return 'Password cannot be the same as your email';
  }
  if (commonPasswords.includes(password.toLowerCase())) {
    return 'That password is too common, please choose another one';
  }
  return null;
}

module.exports = { checkPassword };