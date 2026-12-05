const Stripe = require('stripe');

// the key lives only in server/.env, never in the code
// if it is missing, payments are switched off but the rest of the server still works
const stripe = process.env.STRIPE_SECRET_KEY ? new Stripe(process.env.STRIPE_SECRET_KEY) : null;

module.exports = stripe;