// phone number is optional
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

  if (!/^[+\d\s\-()]+$/.test(trimmed)) {
    return {
      error: 'Phone number can only have digits, spaces, +, - and brackets',
      value: null,
    };
  }

  // remove spaces, dashes and brackets before saving
  const cleaned = trimmed.replace(/[\s\-()]/g, '');
  if (!/^\+?\d{7,15}$/.test(cleaned)) {
    return { error: 'Enter a valid phone number (7 to 15 digits)', value: null };
  }

  return { error: null, value: cleaned };
}

module.exports = { checkPhone };