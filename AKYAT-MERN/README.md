# AKYAT PH Activity 1.1

A standalone MERN version of the AKYAT PH capstone, with its three sides: hikers find a trail, book seats, and review the climb; tour operators publish trips, see bookings land, and reply to reviews; and admins verify operators, manage the trail catalog, and oversee every booking and review. Pages follow the capstone's design and Stitch screens. The main Next.js/Supabase capstone is untouched.

## Run the app

Requires Node.js 22.12+ (Node 24 recommended), npm, and a running MongoDB. Run from this folder:

```powershell
npm install
npm run server
```

Keep that terminal open. In a second terminal in this folder:

```powershell
npm run dev
```

Open http://127.0.0.1:5180 (use this address, not `localhost`: reset links and Google sign-in return to `127.0.0.1`, and a signed-in session belongs to the address it was created on). A signed-in browser tab keeps its session across reloads.

After pulling a change to `server/`, stop `npm run server` (Ctrl+C) and start it again; Node doesn't reload server code on its own.

## Connect MongoDB

1. Run a local MongoDB instance, or use your own MongoDB connection string.
2. Copy `.env.example` to `.env` in this folder and set `MONGODB_URI`. Do not commit credentials. Without `.env`, the API uses `mongodb://127.0.0.1:27017/akyat_activity`.
3. The default API port is 4100; if you change it, update the proxy target in `vite.config.js` too.

On first start, the API copies the six capstone trails from `src/data.js` into the `trails` collection; after that, admins manage them. Operators create trips through the portal; the sample trips in `src/data.js` are never copied into MongoDB. If the API isn't running, Discover shows the sample trails and trips instead and booking is turned off.

## Three kinds of account

Like the capstone, everyone signs in through the same page, and the account type decides what you see.

- **Hiker** (*Book climbs*): Discover, trail pages, booking, My bookings, and reviews. Signing in from **Sign in** or **Book this trip** picks this type.
- **Operator** (*Run tours*): the operator portal. Signing in from **For operators** picks this type. A new operator can only save drafts until an admin verifies the account; operators from before verification existed count as verified.
- **Admin**: the admin pages. Nobody can sign up as an admin. Sign up a normal account, then promote it from this folder (sign in again afterwards):

  ```powershell
  npm run make-admin -- you@example.com
  ```

The type is chosen once, at sign-up. The API enforces it: the wrong account type gets **403**, operators and admins can't book, and an unverified operator gets **403** when publishing. Accounts created before account types existed are treated as operators.

## Screens and actions

**Hikers**

- **Discover:** destination, province, difficulty, and summit-height filters; six trail cards matching the capstone catalog, each showing its next open departure from any operator. The two trails without local photos use a green placeholder.
- **Trail page:** photo header, difficulty, elevation, and duration, then **Choose a departure** with every operator's open trips, seats left, and prices. The selected trip shows its operator, meeting point, and notes, and **Book this trip** sits beside it (a bottom bar on phones). Signed-out hikers are sent to sign in and brought back to the booking.
- **Who's climbing:** pick 1–10 hikers, enter each name as it appears on an ID, check the fare, and confirm.
- **My bookings:** upcoming bookings, then past and cancelled ones.
- **My account** (from My bookings): edit your name or email, or delete your account.
- **Booking page:** reference, status, your party, meeting point, operator, and fare. Cancel it before the trip starts to release the seats.
- **Reviews:** once a trip ends, its booking page asks **How was the climb?**: pick 1–5 stars and write a review. Edit or delete it later. Reviews, the operator's reply, and the trail's average rating show on the trail page and the Discover card.

**Operators**

- **Operator portal:** follows the capstone's `/operator` dashboard: a sidebar with the operator card, **New Expedition**, and Overview / Expeditions / Trails navigation (a scrolling top bar on phones).
- **Overview:** a greeting, four stat cards (upcoming expeditions, seats booked this month, drafts to publish, bookings value this month), the upcoming expeditions table with All / This weekend / Needs action tabs, an action queue, **Live bookings**, and the workspace data card. The portal checks for new bookings every 10 seconds, so a hiker's booking appears without reloading.
- **Expeditions:** every trip with Upcoming / Drafts / Past / Cancelled / All tabs, search, sorting by date or price, and CSV export.
- **Expedition page:** the **Manifest** (who booked, their hikers, reference, and status), trail photo and facts, operator notes, seats, pricing, and meeting point. Edit it, publish a draft, cancel an open trip, move a cancelled one back to drafts, or delete it.
- **Create / edit:** the capstone's three-step form (trail, schedule and seats, meeting point and notes) beside a live hiker preview and a checklist. **Publish expedition** saves it as Open; **Save draft** keeps it a Draft.
- **Trails:** the catalog's routes; **Plan this route** starts a new expedition with the trail filled in.
- **Reviews:** every review of your trips with its rating and expedition. **Reply** adds an answer that shows under the review on the trail page; edit or remove it later.
- **Waiting for verification:** until an admin verifies the account, a banner says so and publishing is refused; drafts still save.

**Admins**

- **Overview:** counts of operators (and how many wait for verification), hikers, expeditions, bookings and their value, trails, and reviews.
- **Operators:** every operator with join date, expedition count, and status. **Verify** lets one publish; **Revoke** takes that away.
- **Trails:** the trail catalog. Add a trail (mountain, route, town, province, height, difficulty, usual length, photo, description), edit it, or delete it. A trail that any expedition uses can't be deleted. New trails appear on Discover, in the operators' trail library, and in the expedition form.
- **Bookings:** the newest 200 bookings across every operator. **Cancel** a confirmed booking to release its seats; the hiker sees it as cancelled by AkyatPH.
- **Reviews:** every review; **Remove** takes one down after a confirmation.

On phones, the admin tables become stacked cards so each row's button stays on screen.

The UI says "expedition" like the capstone; the API and database call them trips. "Full" and "Completed" are worked out from seats and dates, not stored.

### Booking rules

- Only bookings change a trip's seat count. Operators set the number of seats, but never fewer than are already booked.
- Seats are taken in one atomic MongoDB update that only matches while the trip is open, hasn't started, and has room, so a trip can't be overbooked even when two hikers book the last seat at once.
- Booking closes once a trip starts. Hikers can cancel their own booking until then, which releases the seats.
- Cancelling a trip cancels its bookings, and hikers see it as cancelled by the operator. A trip with confirmed bookings can't go back to draft or be deleted until it is cancelled.
- A hiker can't delete their account while they have a confirmed booking on a trip that hasn't finished. After deletion, their past and cancelled bookings stay, and the manifest shows "Deleted account".
- No payment is taken. Totals are what the hikers would pay.
- A hiker can review a confirmed booking once its trip has ended, one review per booking. The review records the trail and operator, so it stays on the trail page if the trip is later deleted.

## API and database

React calls a Node.js/Express API through Vite's `/api` proxy. Mongoose stores `users`, `trails`, `trips`, `bookings`, and `reviews` in MongoDB, plus `sessions`, password resets, and Google sign-in state that expire on their own.

| Collection | Refers to | Notes |
| --- | --- | --- |
| `users` | — | `role` is hiker, operator, or admin; operators have `verified` |
| `trails` | — | `code` is a unique number, never reused |
| `trips` | `owner` → users, `trail` → trails.code | `booked` changes only through bookings |
| `bookings` | `trip` → trips, `hiker` → users | unique `reference` like `AKY-7K2M9Q` |
| `reviews` | `booking` (unique), `trip`, `hiker`, `operator` → users, `trail` → trails.code | 1–5 `rating`, `body`, optional operator `reply` |

| Method | Endpoint | Who | Result |
| --- | --- | --- | --- |
| POST | `/api/auth/signup` | Anyone | Create a hiker or operator account (`role`) |
| POST | `/api/auth/login` | Anyone | Sign in |
| PUT | `/api/auth/me` | Hiker | Change your name and email: `{ name, email }` |
| DELETE | `/api/auth/me` | Hiker | Delete your account and its sessions |
| GET | `/api/expeditions` | Anyone | Open trips from every operator, soonest first |
| GET | `/api/expeditions/:id` | Anyone | One open trip |
| POST | `/api/bookings` | Hiker | Book seats: `{ tripId, hikers: [names] }` |
| GET | `/api/bookings` | Hiker | Your bookings |
| GET | `/api/bookings/:id` | Hiker | One of your bookings |
| POST | `/api/bookings/:id/cancel` | Hiker | Cancel it and release the seats |
| GET | `/api/trips` | Operator | Your trips by departure date |
| POST | `/api/trips` | Operator | Validate and create a trip |
| PUT | `/api/trips/:id` | Operator | Validate and replace a trip's editable fields |
| DELETE | `/api/trips/:id` | Operator | Delete a trip with no confirmed bookings |
| GET | `/api/trips/:id/bookings` | Operator | The trip's manifest |
| GET | `/api/operator/bookings` | Operator | The newest bookings across your trips |
| GET | `/api/trails` | Anyone | The trail catalog with each trail's average rating |
| GET | `/api/trails/:code/reviews` | Anyone | A trail's reviews (first names only) and replies |
| POST | `/api/bookings/:id/review` | Hiker | Review a finished trip: `{ rating, body }` |
| PUT | `/api/reviews/:id` | Hiker | Edit your review |
| DELETE | `/api/reviews/:id` | Hiker, Admin | Delete your review; admins remove any |
| GET | `/api/operator/reviews` | Operator | Reviews of your trips |
| PUT | `/api/operator/reviews/:id/reply` | Operator | Reply (`{ reply }`); an empty reply removes it |
| GET | `/api/admin/overview` | Admin | Counts across the platform |
| GET | `/api/admin/operators` | Admin | Operators with their status and trip counts |
| PUT | `/api/admin/operators/:id` | Admin | Verify or revoke: `{ verified: true }` |
| POST | `/api/admin/trails` | Admin | Add a trail |
| PUT | `/api/admin/trails/:code` | Admin | Edit a trail |
| DELETE | `/api/admin/trails/:code` | Admin | Delete a trail no trip uses |
| GET | `/api/admin/bookings` | Admin | The newest 200 bookings |
| POST | `/api/admin/bookings/:id/cancel` | Admin | Cancel a booking and release its seats |
| GET | `/api/admin/reviews` | Admin | Every review |

### Project structure

```text
server/
  index.js          connect to MongoDB, add the trail catalog to a new database, listen on port 4100
  app.js            Express app: JSON body limit, local-origin check, routers, 404, error handler
  models/           one Mongoose schema per collection: User, Trail, Trip, Booking, Review,
                    Session, PasswordReset, OAuthFlow
  routes/           one router per area: auth, trails, expeditions, bookings, reviews,
                    trips, operator, admin
  middleware/       auth.js (sign-in and account-type checks), params.js (ID and trail-code checks)
  serializers.js    the shape of each record in API responses
  validation.js     request validation shared with the React app
  auth.js           password hashing, tokens, account types
  make-admin.js     npm run make-admin -- you@example.com
  *.test.js         unit tests (npm test)
  test/api.test.js  end-to-end API test (npm run test:api)
src/
  main.jsx          the React app: page addresses, API calls, and state
  Discover.jsx, Hiker.jsx, Operator.jsx, Admin.jsx, Reviews.jsx, Auth.jsx   the pages
  data.js           sample trails and trips, and date and money helpers
```

Each router checks the account type once for all of its routes; for example, every `/api/admin` route requires a signed-in admin.

### Test it in Postman

Run `npm run server` with MongoDB running. Import `AKYAT-MERN.postman_collection.json` from this folder. In the collection's variables, set `password` to at least eight characters, and change `email` and `hikerEmail` to two addresses you haven't signed up with. Sign up an account for `adminEmail` with the same password and run `npm run make-admin -- <adminEmail>`. The collection saves the tokens, the operator, trip, booking, and review IDs, and the new trail's code after each successful response, and each request checks its expected status.

Send the 34 requests in order:

- **Accounts (1–7):** sign up and log in an operator and a hiker, read the operator's ID (`"verified": false`), log in as the admin, and verify the operator.
- **Trips and bookings (8–16):** list trips (`[]`), create an Open trip (**201**), update it, list open trips publicly, book two hikers (**201**), list the hiker's bookings and the operator's manifest, then book once more and cancel that booking as the hiker.
- **Reviews (17–22):** move the trip into the past (only finished trips can be reviewed), review it (**201**), edit the review, read the trail's public reviews, list the operator's reviews, and reply.
- **Admin (23–30):** list trails, add a trail (**201**), edit it, delete it (**204**), read the overview and all bookings, remove the review (**204**), and cancel the booking.
- **Cleanup and hiker account (31–34):** delete the trip (**204**), confirm it's gone, edit the hiker's name and email, and delete the hiker account (**204**).

Requests without a valid token receive **401**; the wrong account type receives **403**. Operators only see their own trips and manifests, and hikers only their own bookings. `GET /api/auth/me` returns the signed-in user, and `POST /api/auth/logout` ends the session. Take screenshots of your own Postman requests and responses for your activity submission.

### Password reset and Google sign-in

The **Forgot password?** link opens a reset form. For this local classroom app, `POST /api/auth/forgot-password` prints a one-use, 15-minute reset link in the `npm run server` terminal. Open that link in the browser and set a new password; existing sessions are invalidated. No email is sent.

**Continue with Google** uses Google's authorization-code flow. A new Google account gets the type selected on the sign-up form; an existing account keeps its type. The first Google sign-in to an existing email/password account removes that password and signs out its other sessions, because sign-up never proved who owns the email; use **Forgot password** to set a new one. To enable it, create a Google OAuth client of type **Web application**, add `http://127.0.0.1:4100/api/auth/google/callback` as an authorized redirect URI, and put its client ID and secret in this folder's `.env` file (copy `.env.example`). Restart `npm run server`. If Google requires test users while the consent screen is in testing, add your Google account there. Do not commit `.env`.

### Validation and privacy

Shared validation (`server/validation.js`) checks real calendar dates, supported status and duration values, text lengths, nonnegative prices, integer seat counts, party sizes of 1–10, and a name for every hiker. Unexpected fields are discarded.

Bookings store only the hikers' names. Birthdates, contact numbers, medical certificates, permits, and payments from the capstone are not part of this activity.

This is a local classroom app. The API binds to loopback and accepts browser requests only from its own UI. Passwords are hashed with scrypt, and sessions are seven-day bearer tokens stored as hashes. A real deployment would also need HTTPS, rate limiting, email for password resets, and operator verification.

## Verification

```powershell
npm test
npm run test:api
npm run build
```

`npm test` runs the unit tests (validation, passwords, account types) and needs nothing running. `npm run test:api` needs MongoDB running but not `npm run server`: it starts its own API on port 4199 against a separate `akyat_api_test` database, which it deletes before and after, and runs 9 groups of checks through every route as hikers, operators, and an admin. It covers the refusals (401, 403, 404, 409, 400) and two hikers booking the last seat at the same moment. Set `TEST_MONGODB_URI` to use another test database; its name must contain "test".

Verified on 2026-12-08 against a local MongoDB test database:

- 15 unit tests, the 9-group API test, and a production build, before and after the server was split into models, routes, and middleware.
- All 34 Postman requests, in order, each returning its expected status. A separate script checked the refusals: an unverified operator can't publish (**403**), an admin can't sign up (**400**), a trip can't use an unknown trail (**400**), a review before the trip ends or a second review gets **409**, an operator can't delete a review (**403**), and a trail in use can't be deleted (**409**).
- In the browser: Discover and trail pages built from the database catalog; a hiker reviews a finished trip and the review shows on the trail page; the operator replies from Reviews; an admin signs in, verifies an operator, adds a trail, and views the overview and all bookings. Checked at a phone-sized width.

Earlier checks (2026-11-25) still apply: every booking endpoint, two hikers booking the last seat at the same time (one succeeds, one gets "This trip is full"), and the live bookings feed.

Google sign-in has not been tested end to end because it needs your own OAuth client credentials in `.env`.

## Activity evidence

UI preview images are saved locally in `output/akyat-activity` and are excluded from Git. These are browser captures, not the full-desktop evidence requested in the assignment. For the final submission, capture your entire desktop while showing:

- Hiker side: Discover, a trail page, the "Who's climbing" checkout, My bookings, and a booking page.
- Operator side: Overview with Live bookings, Expeditions, an expedition page with its manifest, the create and edit form, the delete confirmation, and Reviews with a reply.
- Hiker reviews: the review form on a finished booking and the Reviews section of the trail page.
- Admin side: Overview, Operators (before and after **Verify**), Trails with the add-trail form, Bookings, and Reviews.

Place those captures in the provided activity template. Database screenshots should use an actual connected database, not demo mode. The submission template and PDF are not included in this UI deliverable.
