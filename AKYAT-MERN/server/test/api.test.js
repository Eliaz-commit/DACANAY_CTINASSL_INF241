// End-to-end API test: starts the real server against a throwaway database and runs every
// route the app uses, in the order a hiker, an operator, and an admin would.
// Run with MongoDB running:  npm run test:api
// It uses TEST_MONGODB_URI (default mongodb://127.0.0.1:27017/akyat_api_test), drops that
// database before and after, and never touches the app's own database.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import mongoose from "mongoose";
import { newToken, tokenHash } from "../auth.js";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DB = process.env.TEST_MONGODB_URI || "mongodb://127.0.0.1:27017/akyat_api_test";
const PORT = Number(process.env.TEST_PORT || 4199);
const BASE = `http://127.0.0.1:${PORT}`;
// Dummy Google credentials so /google/start runs; no test talks to Google.
const env = { ...process.env, MONGODB_URI: DB, PORT: String(PORT), GOOGLE_CLIENT_ID: "test-client", GOOGLE_CLIENT_SECRET: "test-secret" };
if (!/test/i.test(new URL(DB).pathname)) throw new Error("TEST_MONGODB_URI must name a database with 'test' in it; this test drops it.");

/** YYYY-MM-DD in Manila, some days from today. */
const day = (offset) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86400000));

async function api(method, path, token, body) {
  const response = await fetch(BASE + path, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: response.status === 204 ? null : await response.json() };
}
/** Calls the API and checks the status, showing the error message when it differs. */
async function expect(status, method, path, token, body) {
  const result = await api(method, path, token, body);
  assert.equal(result.status, status, `${method} ${path} → ${result.status}: ${JSON.stringify(result.body)}`);
  return result.body;
}

async function dropTestDatabase() {
  const connection = await mongoose.createConnection(DB, { serverSelectionTimeoutMS: 5000 }).asPromise();
  await connection.dropDatabase();
  await connection.close();
}

let server;
before(async () => {
  await dropTestDatabase();
  server = spawn(process.execPath, ["server/index.js"], { cwd: ROOT, env });
  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("The API didn't start within 15 seconds.")), 15000);
    server.stdout.on("data", (chunk) => {
      if (String(chunk).includes("API ready")) {
        clearTimeout(timer);
        resolve();
      }
    });
    server.on("exit", (code) => reject(new Error(`The API exited with code ${code}. Is MongoDB running?`)));
  });
});
after(async () => {
  server?.kill();
  await dropTestDatabase();
});

const password = "password123";
const trip = { title: "Pulag sunrise", trail: 0, date: day(10), duration: "Day hike", price: 1500, capacity: 3, status: "Open", meeting: "Baguio", notes: "" };
const s = {}; // tokens and IDs the later steps need

test("accounts: sign up, log in, and refuse bad requests", async () => {
  const op = await expect(201, "POST", "/api/auth/signup", null, { name: "Summit Trails", email: "op@test.local", password, role: "operator" });
  assert.equal(op.user.verified, false);
  s.op = op.token;
  s.opId = op.user.id;
  s.op2 = (await expect(201, "POST", "/api/auth/signup", null, { name: "Rocky Peaks", email: "op2@test.local", password, role: "operator" })).token;
  s.bea = (await expect(201, "POST", "/api/auth/signup", null, { name: "Bea Ramirez", email: "bea@test.local", password })).token;
  s.carlo = (await expect(201, "POST", "/api/auth/signup", null, { name: "Carlo Cruz", email: "carlo@test.local", password })).token;
  await expect(201, "POST", "/api/auth/signup", null, { name: "Ana Admin", email: "admin@test.local", password });

  await expect(400, "POST", "/api/auth/signup", null, { name: "X", email: "x@test.local", password, role: "admin" });
  await expect(409, "POST", "/api/auth/signup", null, { name: "Bea", email: "BEA@test.local", password });
  await expect(400, "POST", "/api/auth/signup", null, { name: "Short", email: "short@test.local", password: "short" });
  await expect(401, "POST", "/api/auth/login", null, { email: "bea@test.local", password: "wrong-password" });
  await expect(401, "GET", "/api/auth/me");
  assert.equal((await expect(200, "GET", "/api/auth/me", s.bea)).user.role, "hiker");
});

test("security headers: API responses can't be sniffed, framed, or cached", async () => {
  const response = await fetch(BASE + "/api/trails");
  assert.equal(response.headers.get("x-content-type-options"), "nosniff");
  assert.equal(response.headers.get("x-frame-options"), "DENY");
  assert.match(response.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(response.headers.get("cache-control"), "no-store");
});

test("google sign-in: a ticket works only in the browser that started the sign-in", async () => {
  const start = await fetch(BASE + "/api/auth/google/start", { redirect: "manual" });
  assert.equal(new URL(start.headers.get("location")).host, "accounts.google.com");
  const setCookie = start.headers.get("set-cookie");
  assert.match(setCookie, /akyat_google=[a-f0-9]{64};.*HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  const bind = /akyat_google=([a-f0-9]{64})/.exec(setCookie)[1];

  // A ticket as the callback leaves it, for Bea's account and this browser.
  const ticket = newToken();
  const db = await mongoose.createConnection(DB, { serverSelectionTimeoutMS: 5000 }).asPromise();
  const bea = await db.collection("users").findOne({ email: "bea@test.local" });
  await db.collection("oauthflows").insertOne({ tokenHash: tokenHash(ticket), userId: bea._id, kind: "ticket", bindHash: tokenHash(bind), expiresAt: new Date(Date.now() + 60000) });
  await db.close();

  const exchange = (cookie) =>
    fetch(BASE + "/api/auth/google/exchange", { method: "POST", headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify({ ticket }) });
  assert.equal((await exchange()).status, 400, "a ticket link sent to someone else's browser");
  assert.equal((await exchange(`akyat_google=${newToken()}`)).status, 400, "another browser's cookie");
  const ok = await exchange(`akyat_google=${bind}`);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).user.email, "bea@test.local");
});

test("admin: make-admin promotes an account, and only admins reach admin routes", async () => {
  execFileSync(process.execPath, ["server/make-admin.js", "admin@test.local"], { cwd: ROOT, env });
  const admin = await expect(200, "POST", "/api/auth/login", null, { email: "admin@test.local", password });
  assert.equal(admin.user.role, "admin");
  s.admin = admin.token;
  await expect(403, "GET", "/api/admin/overview", s.bea);
  await expect(403, "GET", "/api/admin/overview", s.op);
  await expect(403, "POST", "/api/bookings", s.admin, { tripId: "0".repeat(24), hikers: ["Ana"] });
});

test("trails: the catalog is seeded with the six capstone trails", async () => {
  const trails = await expect(200, "GET", "/api/trails");
  assert.equal(trails.length, 6);
  assert.deepEqual(trails.map((t) => t.code), [0, 1, 2, 3, 4, 5]);
  assert.equal(trails[0].name, "Mt. Pulag");
});

test("operators: unverified ones save drafts only; verified ones publish", async () => {
  await expect(403, "POST", "/api/trips", s.op, trip);
  await expect(400, "POST", "/api/trips", s.op, { ...trip, status: "Draft", trail: 99 });
  await expect(400, "POST", "/api/trips", s.op, { ...trip, status: "Draft", date: "2026-02-30" });
  await expect(403, "POST", "/api/trips", s.bea, { ...trip, status: "Draft" });
  s.trip = (await expect(201, "POST", "/api/trips", s.op, { ...trip, status: "Draft", booked: 99 })).id;
  assert.equal((await expect(200, "GET", "/api/trips", s.op))[0].booked, 0, "a new trip starts with no seats taken");

  const verified = await expect(200, "PUT", `/api/admin/operators/${s.opId}`, s.admin, { verified: true });
  assert.equal(verified.verified, true);
  await expect(200, "PUT", `/api/trips/${s.trip}`, s.op, trip);
  const open = await expect(200, "GET", "/api/expeditions");
  assert.equal(open.find((t) => t.id === s.trip)?.operator, "Summit Trails");
  await expect(404, "PUT", `/api/trips/${s.trip}`, s.op2, { ...trip, status: "Draft" });
  await expect(400, "GET", "/api/trips/not-an-id/bookings", s.op);
});

test("bookings: seats are taken atomically and never overbooked", async () => {
  await expect(400, "POST", "/api/bookings", s.bea, { tripId: s.trip, hikers: [] });
  await expect(400, "POST", "/api/bookings", s.bea, { tripId: s.trip, hikers: ["Bea", " "] });
  const booking = await expect(201, "POST", "/api/bookings", s.bea, { tripId: s.trip, hikers: ["Bea Ramirez", "Ana Ramirez"] });
  assert.match(booking.reference, /^AKY-[A-Z2-9]{6}$/);
  assert.equal(booking.total, 3000);
  s.beaBooking = booking.id;

  // One seat left, two hikers book it at the same moment: exactly one gets it.
  const race = await Promise.all([
    api("POST", "/api/bookings", s.bea, { tripId: s.trip, hikers: ["Lia Ramirez"] }),
    api("POST", "/api/bookings", s.carlo, { tripId: s.trip, hikers: ["Carlo Cruz"] }),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  const loser = race.find((r) => r.status === 409);
  assert.equal(loser.body.error, "This trip is full.");
  const winner = race.find((r) => r.status === 201);
  const ownerToken = race[0] === winner ? s.bea : s.carlo;

  assert.equal((await expect(200, "GET", "/api/trips", s.op))[0].booked, 3);
  await expect(409, "PUT", `/api/trips/${s.trip}`, s.op, { ...trip, capacity: 2 });
  await expect(409, "PUT", `/api/trips/${s.trip}`, s.op, { ...trip, status: "Draft" });
  await expect(409, "DELETE", `/api/trips/${s.trip}`, s.op);

  const manifest = await expect(200, "GET", `/api/trips/${s.trip}/bookings`, s.op);
  assert.equal(manifest.length, 2);
  await expect(404, "GET", `/api/trips/${s.trip}/bookings`, s.op2);
  await expect(404, "GET", `/api/bookings/${s.beaBooking}`, s.carlo);

  // Cancelling releases the seat, once.
  await expect(200, "POST", `/api/bookings/${winner.body.id}/cancel`, ownerToken, {});
  await expect(409, "POST", `/api/bookings/${winner.body.id}/cancel`, ownerToken, {});
  assert.equal((await expect(200, "GET", "/api/trips", s.op))[0].booked, 2);
  s.carloBooking = (await expect(201, "POST", "/api/bookings", s.carlo, { tripId: s.trip, hikers: ["Carlo Cruz"] })).id;
});

test("bookings: one hiker can't hold more than 10 seats on a trip", async () => {
  const big = { ...trip, title: "Ulap day hike", capacity: 30 };
  big.id = (await expect(201, "POST", "/api/trips", s.op, big)).id;
  const names = (n) => Array.from({ length: n }, (_, i) => `Hiker ${i + 1}`);
  await expect(201, "POST", "/api/bookings", s.carlo, { tripId: big.id, hikers: names(8) });
  await expect(409, "POST", "/api/bookings", s.carlo, { tripId: big.id, hikers: names(3) });
  await expect(201, "POST", "/api/bookings", s.carlo, { tripId: big.id, hikers: names(2) });
  await expect(409, "POST", "/api/bookings", s.carlo, { tripId: big.id, hikers: names(1) });
  assert.equal((await expect(200, "GET", "/api/trips", s.op)).find((t) => t.id === big.id).booked, 10, "refused seats are released");
  await expect(201, "POST", "/api/bookings", s.bea, { tripId: big.id, hikers: names(1) });
  await expect(200, "PUT", `/api/trips/${big.id}`, s.op, { ...big, status: "Cancelled" });
  await expect(204, "DELETE", `/api/trips/${big.id}`, s.op);
});

test("reviews: only after the trip ends, one per booking, with an operator reply", async () => {
  await expect(409, "POST", `/api/bookings/${s.beaBooking}/review`, s.bea, { rating: 5, body: "Great" });
  await expect(200, "PUT", `/api/trips/${s.trip}`, s.op, { ...trip, date: day(-5) });
  await expect(400, "POST", `/api/bookings/${s.beaBooking}/review`, s.bea, { rating: 6, body: "Too good" });
  const review = await expect(201, "POST", `/api/bookings/${s.beaBooking}/review`, s.bea, { rating: 4, body: "Cold but worth it." });
  s.review = review.id;
  await expect(409, "POST", `/api/bookings/${s.beaBooking}/review`, s.bea, { rating: 5, body: "Again" });
  await expect(404, "PUT", `/api/reviews/${s.review}`, s.carlo, { rating: 1, body: "Not mine" });
  await expect(200, "PUT", `/api/reviews/${s.review}`, s.bea, { rating: 5, body: "Worth every step." });

  const trail = (await expect(200, "GET", "/api/trails"))[0];
  assert.deepEqual([trail.rating, trail.reviews], [5, 1]);
  const [shown] = await expect(200, "GET", "/api/trails/0/reviews");
  assert.equal(shown.hiker, "Bea", "other hikers see first names only");
  assert.equal(shown.operator, "Summit Trails");

  assert.equal((await expect(200, "GET", "/api/operator/reviews", s.op)).length, 1);
  assert.equal((await expect(200, "GET", "/api/operator/reviews", s.op2)).length, 0);
  await expect(404, "PUT", `/api/operator/reviews/${s.review}/reply`, s.op2, { reply: "Not my trip" });
  await expect(200, "PUT", `/api/operator/reviews/${s.review}/reply`, s.op, { reply: "Salamat, Bea!" });
  const mine = await expect(200, "GET", "/api/bookings", s.bea);
  assert.equal(mine.find((b) => b.id === s.beaBooking).review.reply, "Salamat, Bea!");
  await expect(403, "DELETE", `/api/reviews/${s.review}`, s.op);
});

test("admin: trail catalog, all bookings, and moderation", async () => {
  const added = await expect(201, "POST", "/api/admin/trails", s.admin, {
    name: "Mt. Pinatubo", route: "Crater trail", location: "Capas, Tarlac", province: "Tarlac",
    masl: 1486, level: 3, typicalDays: 1, image: "", description: "Lahar canyons to a crater lake.",
  });
  assert.equal(added.code, 6);
  await expect(400, "POST", "/api/admin/trails", s.admin, { ...added, image: "../secret.jpg" });
  assert.equal((await expect(200, "PUT", `/api/admin/trails/6`, s.admin, { ...added, level: 4 })).level, 4);
  await expect(409, "DELETE", "/api/admin/trails/0", s.admin);
  await expect(204, "DELETE", "/api/admin/trails/6", s.admin);
  await expect(404, "DELETE", "/api/admin/trails/6", s.admin);

  const overview = await expect(200, "GET", "/api/admin/overview", s.admin);
  assert.equal(overview.operators, 2);
  assert.equal(overview.hikers, 2);
  assert.equal(overview.reviews, 1);
  assert.ok((await expect(200, "GET", "/api/admin/bookings", s.admin)).length >= 3);
  assert.equal((await expect(200, "GET", "/api/admin/operators", s.admin)).length, 2);

  await expect(204, "DELETE", `/api/reviews/${s.review}`, s.admin);
  assert.equal((await expect(200, "GET", "/api/trails"))[0].reviews, 0);
  await expect(200, "POST", `/api/admin/bookings/${s.beaBooking}/cancel`, s.admin);
  await expect(409, "POST", `/api/admin/bookings/${s.beaBooking}/cancel`, s.admin);
  assert.equal((await expect(200, "GET", `/api/bookings/${s.beaBooking}`, s.bea)).cancelledBy, "admin");
});

test("operators: cancelling a trip cancels its bookings, then it can be deleted", async () => {
  await expect(200, "PUT", `/api/trips/${s.trip}`, s.op, { ...trip, date: day(-5), status: "Cancelled" });
  assert.equal((await expect(200, "GET", `/api/bookings/${s.carloBooking}`, s.carlo)).cancelledBy, "operator");
  await expect(204, "DELETE", `/api/trips/${s.trip}`, s.op);
  assert.deepEqual(await expect(200, "GET", "/api/trips", s.op), []);
});

test("hiker account: edit, then delete, and the old token stops working", async () => {
  await expect(409, "PUT", "/api/auth/me", s.carlo, { name: "Carlo", email: "bea@test.local" });
  await expect(200, "PUT", "/api/auth/me", s.carlo, { name: "Carlo D. Cruz", email: "carlo.cruz@test.local" });
  await expect(403, "DELETE", "/api/auth/me", s.op);
  await expect(204, "DELETE", "/api/auth/me", s.carlo);
  await expect(401, "GET", "/api/auth/me", s.carlo);
  await expect(204, "POST", "/api/auth/logout", s.bea);
  await expect(401, "GET", "/api/bookings", s.bea);
});

// Last, because it uses up this IP's sign-in allowance.
test("rate limit: repeated sign-in attempts get 429", async () => {
  const statuses = [];
  let limited;
  for (let i = 0; i < 25 && !limited; i++) {
    const response = await fetch(BASE + "/api/auth/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: "bea@test.local", password: "wrong-password" }) });
    statuses.push(response.status);
    if (response.status === 429) limited = response;
  }
  assert.equal(statuses[0], 401);
  assert.ok(limited, `never limited: ${statuses.join(",")}`);
  assert.ok(Number(limited.headers.get("retry-after")) > 0);
});
