# Parcel Swift

Home-to-home parcel delivery. Customers book a pickup and follow it, agents claim jobs and update them, admins run the operation.

- **client**: React 19, Vite and three.js
- **server**: Node, Express 5 and MongoDB

## Run it locally

You need Node 20.19 or newer and a MongoDB database.

```bash
cd server
npm install
cp .env.example .env     # then fill in MONGO_URI and JWT_SECRET
npm run dev              # http://localhost:5000
```

```bash
cd client
npm install
npm start                # http://localhost:3000
```

Without a Google key in development, every trip is priced as 5 km.

### The first admin

Everyone who signs up is a customer. Sign up on the site, then:

```bash
cd server
npm run set-role -- you@example.com admin
```

At the next login the site shows a QR code. Scan it with an authenticator app such as Google Authenticator: every admin login needs a code from it. If an admin loses their phone, run `npm run reset-two-step -- you@example.com`.

After that, change roles on the People page. `npm run list-staff` lists every admin and agent.

New customers must confirm their email before booking. In development without Gmail settings, the link is printed in the server's terminal.

## Deploy

**Server (Render)**. Set these variables:

| Variable | Value |
| --- | --- |
| `MONGO_URI` | Your MongoDB connection string |
| `JWT_SECRET` | At least 32 random characters. The server won't start with less. |
| `FRONTEND_URL` | `https://parcelswift.vercel.app` |
| `GOOGLE_MAPS_API_KEY` | A key with the Distance Matrix API and Places API (New) enabled. Without the first, bookings are refused. The second gives address suggestions. |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail address and app password. Required: new customers can't book until they open the emailed link. |

Start command: `npm start`. Don't set `NODE_ENV` to `development` there.

**Client (Vercel)**. Set the root directory to `client`. `vercel.json` handles the build, the security headers, and passing `/api` through to the server. If the server's address changes, update it there. The client needs no environment variables. Delete `REACT_APP_GOOGLE_MAPS_API_KEY` and `REACT_APP_API_BASE_URL` from Vercel, and delete the old browser key in Google Cloud.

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
- **Keys and passwords** stay on the server. The browser asks our server for address suggestions, and the server asks Google.
- **Prices** are worked out on the server (`server/utils/pricing.js`). A total sent by the browser is only compared.
- **Input** passes through a schema (`server/middleware/validate.js`), which also stops MongoDB operator injection.
- **Tracking pages** are public and show only status and city.
- **Agents** see names and phone numbers only for jobs they have claimed.
- **Limits** apply to logins, sign ups, password resets, tracking and quotes. They are counted in memory, so use a shared store such as Redis if you run more than one server.

Changing `JWT_SECRET` logs everyone out and makes saved authenticator secrets unreadable, so run `reset-two-step` for each admin afterwards.

Payment is cash at pickup only.
