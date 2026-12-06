# PlaySync

PlaySync is a website for booking sports facilities in Karachi and finding other players for a game. Players can search facilities on a list or a map, book a slot, pay by card (Stripe test mode), review the facility afterwards, and post or join games. Facility owners list their venues and slots, and an admin approves them.

This project was built for our Software Engineering course at IBA Karachi.

## Team

- Umer Bin Affan (30497)
- Rayan Adil (30556)
- Saad Godil (31616)
- Khurram Wali (31754)
- Syed Fraz Ali (27166)

## Features

**Players**
- Search facilities by name, area, sport, price and distance, on a list or on a map
- Book a slot (held for 10 minutes), pay in Stripe test mode, and cancel (a paid booking is refunded)
- Write a review and rating after a paid booking has finished
- Post a game from a booking, find open games, join and leave games
- Notifications in the app and by e-mail

**Facility owners**
- Add a facility with photos, sports and a map pin
- Create bookable slots and see who booked, with the player's phone number

**Admin**
- Approve, reject or block facilities
- Suspend or reactivate user accounts

## Built with

- Client: React 19, Vite, Tailwind CSS, React Router, Leaflet (OpenStreetMap)
- Server: Node.js, Express
- Database: PostgreSQL
- Login: JWT and bcrypt
- Payments: Stripe Checkout (test mode)
- E-mail: Nodemailer with Gmail
- Tests: Jest and Supertest

## Folder structure

```
PlaySync
├── client        React website
├── server
│   ├── routes    API routes
│   ├── sql       database scripts 001 to 007
│   ├── scripts   admin and demo data scripts
│   ├── tests     automated tests
│   └── utils     payments, e-mail, notifications
├── test-results-sprint2.txt   output of the Sprint 2 test run
└── README.md
```

## How to run it on your computer

You need Node.js and PostgreSQL installed.

**1. Get the code**
```
git clone https://github.com/umer9290/PlaySync.git
cd PlaySync
```

**2. Create the database**

Create an empty PostgreSQL database called `playsync`. Then run the files in `server/sql` one by one, in this order: `001_create_tables.sql`, `002_add_phone.sql`, `003_create_bookings.sql`, `004_add_payment.sql`, `005_create_notifications.sql`, `006_create_reviews.sql`, `007_create_matches.sql`.

**3. Set up the server**
```
cd server
npm install
```
Copy `.env.example` to a new file called `.env` and fill in your values:
```
PORT=5000
DB_HOST=localhost
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=your_password
DB_NAME=playsync
JWT_SECRET=any_long_random_text
CLIENT_URL=http://localhost:5173
STRIPE_SECRET_KEY=sk_test_your_key
EMAIL_USER=your_gmail_address
EMAIL_PASS=your_gmail_app_password
```
`STRIPE_SECRET_KEY` is only needed for payments and `EMAIL_USER` and `EMAIL_PASS` only for e-mails. The rest of the app works without them.

Start the server:
```
npm start
```
It runs on http://localhost:5000.

**4. Set up the client**

Open a second terminal:
```
cd client
npm install
npm run dev
```
Open the address it prints, normally http://localhost:5173.

## Admin account and demo data

Admins cannot register on the website. Create one from the `server` folder:
```
node scripts/createAdmin.js
```

To fill the app with demo data, run these from the `server` folder, in this order:
```
node scripts/seedFacilities.js
node scripts/seedPlayers.js
```
This creates 10 facilities in Clifton and DHA, 30 players, and sample reviews and bookings.

| Role | E-mail | Password |
| --- | --- | --- |
| Owner | owner1@test.com to owner10@test.com | owner1234 |
| Player | player1@test.com to player30@test.com | player1234 |

Note: running `seedFacilities.js` removes the facilities that are already in the database. To remove only the demo data, run each script again with `--remove`.

## Paying with a test card

Payments run in Stripe test mode, so no real money is used. On the Stripe page, use the card number `4242 4242 4242 4242` with any future expiry date, any 3-digit security code and any postal code.

## Running the tests

From the `server` folder:
```
npm test
```
There are 274 automated tests. They use the database from your `.env` file and remove the test users they create. The result of our Sprint 2 run is saved in `test-results-sprint2.txt`.

## Project documents

The Sprint 2 backlog, the test cases and the user manual were handed in on LMS.

## Known limitations

- Only players can cancel a booking, owners cannot.
- Payments are confirmed or refunded when the player opens My Bookings again, because Stripe webhooks are not set up.
- Players are not suspended automatically after repeated cancellations. The admin does it by hand.
- Owners are not notified when the admin approves, rejects or blocks their facility. They see the status on My Facilities.
- Logging out clears the token in the browser only. The token stays valid for 8 hours.

## Repository

https://github.com/umer9290/PlaySync
