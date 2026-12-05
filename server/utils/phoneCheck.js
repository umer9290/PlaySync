// phone number is optional
// allowed formats: 03001234567 or +92 300 1234567 (spaces and dashes are ignored)
// returns { error, value } - value is the cleaned number or null
function checkPhone(phone) {
  if (phone === undefined || phone === null) {
    return { error: null, value: null };
  }
  if (typeof phone !== 'string') {
    return { error: 'Phone number must be text', value: null };
  }

  const trimmed = phone.trim();
  if (trimmed === '') {
    return { error: null, value: null };
  }

  // only digits, spaces, dashes and a + are allowed
  if (!/^[\d\s+-]+$/.test(trimmed)) {
    return {
      error: 'Phone number can only have digits, spaces, dashes and a leading +',
      value: null,
    };
  }

  const cleaned = trimmed.replace(/[\s-]/g, '');
  if (!/^(03\d{9}|\+923\d{9})$/.test(cleaned)) {
    return {
      error: 'Enter a phone number like 03001234567 or +92 300 1234567',
      value: null,
    };
  }

  return { error: null, value: cleaned };
}

module.exports = { checkPhone };