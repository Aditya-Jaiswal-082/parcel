# Parcel Swift

Home-to-home parcel delivery. Customers book a pickup and follow it, agents claim jobs and update them, admins run the operation.

- **client**: React 19, Vite and three.js
- **server**: Node, Express 5 and MongoDB

## Run it locally

You need Node 20.19 or newer and a MongoDB database.

```bash
npm run setup     # once: installs both parts
npm run dev       # starts the server (5000) and the website (3000)
```

Before the first start, copy `server/.env.example` to `server/.env` and fill in `MONGO_URI` and `JWT_SECRET`. Then open http://localhost:3000.

Saved changes show up on their own: the page updates, and the server restarts. Local work never touches Render or Vercel. Only pushing to GitHub does. `npm start` in the server folder is for Render: it doesn't notice changes.

After copying in a new version, stop the server (Ctrl+C), run `npm run setup`, and start it again. If the website is newer than the running server, a notice on every page says so.

The first lines the server prints say which database it is using and how many accounts it has. Accounts live in the database, so one made on the live site can't log in to a different local database. If a local login fails, the reason is printed in the terminal. Without email, `npm run reset-link -- you@example.com` in the server folder prints a link to choose a new password.

No Google key or email account is needed to try it.

### The first admin

Everyone who signs up is a customer. Sign up on the site, then:

```bash
cd server
npm run set-role -- you@example.com admin
```

At the next login the site shows a QR code. Scan it with an authenticator app such as Google Authenticator: every admin login needs a code from it. If an admin loses their phone, run `npm run reset-two-step -- you@example.com`.

After that, change roles on the People page. `npm run list-staff` lists every admin and agent.

## Running the business

Everything is in the Control centre, after an admin logs in.

| Page | What it does |
| --- | --- |
| Overview | What needs attention, bookings, money, and a switch to pause bookings |
| Deliveries | Every parcel: agent, status, photos, prescriptions, refunds, CSV download |
| Routes | Group waiting parcels into one ordered round for an agent |
| UPI payments | Match customers' UPI references with your bank account |
| Claims | Loss and damage, each with 48 hours to settle from when it was raised |
| Agents and pay | Cash to collect from each agent, and pay you owe them |
| Service areas | Pincodes that are open, coming soon or paused |
| Prices and rules | Prices, UPI ID, WhatsApp number, prepaid packs, agent pay, cover, limits |
| People | Invite agents and admins, pause accounts, change roles, create password links |
| Ratings | What customers say about agents, and agents about customers |
| Support | Answer customers and agents, send announcements |
| Activity | A record of every admin change |
| System | Is email working? Are address suggestions working? |

### Service areas

`server/data/service-areas.json` fills the database the first time the server starts. After that, add or change areas on the Service areas page. Editing the file later has no effect.

An open area needs a map position (latitude, longitude), because prices depend on it. **The starting positions are approximate centres. Check them against Google Maps before you launch.** Areas marked as coming soon show on the site and collect emails. Everyone waiting gets one email when you open the area.

### How a delivery works

1. The customer books, and pays by UPI, cash or a prepaid drop. Prescription medicine waits until an admin approves the prescription.
2. An admin puts the parcel on a route, or an agent claims it as a single job.
3. At pickup the agent checks the contents and takes a photo.
4. At the door the agent takes a photo and enters the recipient's 4-digit code. Five wrong codes lock it until the office steps in.
5. If nobody takes it, the agent photographs the door. It gets one free try on the next route, then goes back to the sender.
6. When a route ends, the agent's pay is worked out. An admin sends it by UPI and marks it as paid.

### Good to know

- **UPI is checked by hand.** There is no payment gateway, so an admin must look for each reference in the bank account. A reference can be used only once.
- **Photos are kept in the database**, because Render's free plan deletes files. They remove themselves after 90 days (180 with a claim). Prescriptions go a week after the delivery ends.
- **Email alerts** go to customers, admins and agents once `BREVO_API_KEY` and `EMAIL_FROM` are set. Choose which staff alerts to send in Prices and rules. One delivery uses roughly 9 emails, so Brevo's free 300 a day covers about 30 deliveries.
- **Google Maps lookups are off** even when a key is set, because Google charges for them. Turn them on in Prices and rules. The directions buttons are ordinary links and never cost anything.

## Deploy

**Server (Render)**. Set these variables:

| Variable | Value |
| --- | --- |
| `MONGO_URI` | Your MongoDB connection string |
| `JWT_SECRET` | At least 32 random characters. The server won't start with less. |
| `FRONTEND_URL` | `https://parcelswift.vercel.app` |
| `ORIGIN_SECRET` | A long random value, the same as on Vercel. Lets the server tell visitors apart. |
| `ALLOWED_ORIGINS` | Only if the site has more than one address: the others, separated by commas |
| `BREVO_API_KEY` | From a free account at brevo.com (SMTP & API page) |
| `EMAIL_FROM` | The sender address you verified in Brevo |
| `GOOGLE_MAPS_API_KEY` | Optional. A key with the Distance Matrix API and Places API (New) enabled, for road distances and fuller suggestions |

Render's free plan blocks the ports Gmail needs, so `EMAIL_USER` and `EMAIL_PASS` only work on your own computer or a paid plan. Until email works, customers can book without confirming their address. Once it does, they must confirm first.

Start command: `npm start`. Don't set `NODE_ENV` to `development` there.

**Client (Vercel)**. Set the root directory to `client`. `vercel.json` handles the build, the security headers, and passing `/api` through to the server. If the server's address changes, update it there. The client needs one variable, `ORIGIN_SECRET`, with the same value as on Render. Vercel adds it on the way to Render, so it never reaches the browser. The System page shows whether the two match. Delete `REACT_APP_GOOGLE_MAPS_API_KEY` and `REACT_APP_API_BASE_URL` from Vercel, and delete the old browser key in Google Cloud.

Deploy both together: the new client doesn't work with the old server, or the other way round.

## Tests

```bash
cd server
TEST_MONGO_URI=mongodb://127.0.0.1:27017/parcelswift_test npm test
```

The database is wiped, so its name must contain "test".

## How security works

- **Sessions** are HttpOnly, SameSite cookies that page scripts can't read. Changing a password or role ends existing sessions.
- **Roles** are read from the database on each request. Signing up always creates a customer.
- **Admins** also need a code from an authenticator app. Until it is entered, the session can't open anything. Admin sessions last 12 hours.
- **Keys and passwords** stay on the server. The browser asks our server for address suggestions, and the server asks Google or Photon (OpenStreetMap).
- **Prices** are worked out on the server (`server/utils/pricing.js`). A total sent by the browser is only compared.
- **Input** passes through a schema (`server/middleware/validate.js`), which also stops MongoDB operator injection.
- **Tracking pages** are public and show only status and city.
- **Agents** see names and phone numbers only for jobs they have claimed.
- **Handover codes** are never part of a list. The customer opens one at a time, an admin's look is recorded, and agents never receive them.
- **Photos** are checked, stripped of hidden location details, and shown only to the people involved. Agents never see prescriptions.
- **Prices, UPI amounts, pay and claim limits** are worked out on the server. The browser only shows them.
- **Admin changes** are written to the Activity page.
- **Limits** apply to logins, sign ups, password resets, tracking and quotes. They are counted in memory, so use a shared store such as Redis if you run more than one server.

Changing `JWT_SECRET` logs everyone out and makes saved authenticator secrets unreadable, so run `reset-two-step` for each admin afterwards.

## Search engines and AI assistants

The build writes the public pages as plain HTML, so crawlers that don't run JavaScript can read them. It also writes `robots.txt`, `sitemap.xml`, `llms.txt` and the structured data. The words, the owner's details and the site address are in `client/src/lib/seo.js`. If the site moves to its own domain, change `SITE` there and `FRONTEND_URL` on Render. The page text must stay true: the same facts are given to search engines.

The build reads areas and prices from the live server, so redeploy the website after you change prices. A new public page goes in `PAGES` in `seo.js`, in `App.jsx`, and in the list of pages in `client/vercel.json`.

[LISTINGS.md](LISTINGS.md) has the steps to do outside the code: Search Console, Bing, Google Business Profile and other listings.

## Licence

Copyright (c) 2026 Aditya Jaiswal. All rights reserved. See [LICENSE](LICENSE). The libraries used keep their own licences, listed at `/licenses.txt` on the site.
