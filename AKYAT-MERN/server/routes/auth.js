// /api/auth: sign up, log in, password reset, Google sign-in, and the hiker's own account.
import { Router } from "express";
import { ROLES, hashPassword, newToken, tokenHash, validateCredentials, validateProfile, verifyPassword } from "../auth.js";
import { manilaToday, tripEndDate } from "../validation.js";
import { requireAuth, requireHikerAccount } from "../middleware/auth.js";
import { rateLimit } from "../middleware/rateLimit.js";
import { publicUser } from "../serializers.js";
import Booking from "../models/Booking.js";
import OAuth from "../models/OAuthFlow.js";
import Reset from "../models/PasswordReset.js";
import Session from "../models/Session.js";
import User from "../models/User.js";

const router = Router();
const uiOrigin = "http://127.0.0.1:5180";
const googleRedirect = process.env.GOOGLE_REDIRECT_URI || "http://127.0.0.1:4100/api/auth/google/callback";
// Sign-in, sign-up, and reset requests per IP: slows password guessing and scrypt floods.
const limit = rateLimit({ max: 20, windowMs: 10 * 60000 });
// Hashed against when an account has no password, so a missing account answers as slowly as a wrong password.
const dummyHash = hashPassword(newToken());
// Google sign-in is tied to the browser that started it: a cookie set at /start must come back at /callback and /exchange.
const BIND_COOKIE = "akyat_google";
const bindCookie = (req) => /(?:^|;\s*)akyat_google=([a-f0-9]{64})(?:;|$)/.exec(req.get("Cookie") || "")?.[1] ?? "";

/** Starts a seven-day session and sends its token with the user. */
async function issueSession(user, res, status = 200) {
  const token = newToken();
  await Session.create({ userId: user._id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 7 * 86400000) });
  res.status(status).json({ token, user: publicUser(user) });
}

router.post("/signup", limit, async (req, res) => {
  const { name, email, password, role } = validateCredentials(req.body, true);
  if (await User.exists({ email })) return res.status(409).json({ error: "An account with this email already exists." });
  const user = await User.create({ name, email, role, passwordHash: await hashPassword(password), ...(role === "operator" ? { verified: false } : {}) });
  await issueSession(user, res, 201);
});
router.post("/login", limit, async (req, res) => {
  const { email, password } = validateCredentials(req.body);
  const user = await User.findOne({ email }).select("+passwordHash");
  const valid = await verifyPassword(password, user?.passwordHash ?? (await dummyHash));
  if (!user || !valid)
    return res.status(401).json({ error: "Incorrect email or password." });
  await issueSession(user, res);
});
router.post("/forgot-password", limit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email || email.length > 254) return res.status(400).json({ error: "Enter your email address." });
  const user = await User.findOne({ email });
  if (user) {
    const token = newToken();
    await Reset.deleteMany({ userId: user._id });
    await Reset.create({ userId: user._id, tokenHash: tokenHash(token), expiresAt: new Date(Date.now() + 15 * 60000) });
    console.log(`Local password reset for ${email}: ${uiOrigin}/#reset=${token}`);
  }
  res.json({ message: "If that account exists, a reset link was printed in the API terminal. It expires in 15 minutes." });
});
router.post("/reset-password", limit, async (req, res) => {
  const { token, password } = req.body || {};
  if (typeof token !== "string" || !/^[a-f0-9]{64}$/.test(token) || typeof password !== "string" || password.length < 8 || password.length > 128)
    return res.status(400).json({ error: "Use a valid reset link and a password of 8 to 128 characters." });
  const reset = await Reset.findOneAndDelete({ tokenHash: tokenHash(token), expiresAt: { $gt: new Date() } });
  if (!reset) return res.status(400).json({ error: "This reset link expired or was already used." });
  await User.updateOne({ _id: reset.userId }, { passwordHash: await hashPassword(password) });
  await Session.deleteMany({ userId: reset.userId });
  res.json({ message: "Password changed. Sign in with your new password." });
});

// ── Google sign-in (authorization-code flow) ──

router.get("/google/config", (req, res) => res.json({ enabled: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) }));
router.get("/google/start", limit, async (req, res) => {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return res.redirect(`${uiOrigin}/#google-error=not-configured`);
  const state = newToken();
  // The account type a new Google user gets; existing accounts keep theirs.
  const role = ROLES.includes(req.query.role) ? req.query.role : "hiker";
  const bind = newToken();
  await OAuth.create({ tokenHash: tokenHash(state), kind: "state", role, bindHash: tokenHash(bind), expiresAt: new Date(Date.now() + 10 * 60000) });
  res.cookie(BIND_COOKIE, bind, { httpOnly: true, sameSite: "lax", secure: googleRedirect.startsWith("https:"), path: "/api/auth/google", maxAge: 10 * 60000 });
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  for (const [key, value] of Object.entries({ client_id: process.env.GOOGLE_CLIENT_ID, redirect_uri: googleRedirect, response_type: "code", scope: "openid email profile", state })) url.searchParams.set(key, value);
  res.redirect(url.toString());
});
router.get("/google/callback", async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const flow = /^[a-f0-9]{64}$/.test(state) && await OAuth.findOneAndDelete({ tokenHash: tokenHash(state), kind: "state", bindHash: tokenHash(bindCookie(req)), expiresAt: { $gt: new Date() } });
  if (!flow || !code || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) return res.redirect(`${uiOrigin}/#google-error=failed`);
  try {
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID, client_secret: process.env.GOOGLE_CLIENT_SECRET, redirect_uri: googleRedirect, grant_type: "authorization_code" }), signal: AbortSignal.timeout(10000) });
    if (!tokenResponse.ok) throw new Error("Google token exchange failed");
    const googleTokens = await tokenResponse.json();
    const profileResponse = await fetch("https://openidconnect.googleapis.com/v1/userinfo", { headers: { Authorization: `Bearer ${googleTokens.access_token}` }, signal: AbortSignal.timeout(10000) });
    if (!profileResponse.ok) throw new Error("Google profile request failed");
    const profile = await profileResponse.json();
    if (!profile.email_verified || !profile.sub || !profile.email) throw new Error("Google email not verified");
    const email = profile.email.toLowerCase();
    // The linked account wins: its email may have been edited, and someone else may now use the old one.
    let user =
      (await User.findOne({ googleId: profile.sub }).select("+googleId")) ??
      (await User.findOne({ email }).select("+googleId"));
    if (user && user.googleId && user.googleId !== profile.sub) throw new Error("Account mismatch");
    if (user && !user.googleId) {
      // First Google sign-in for an account found by email. Sign-up never proves who owns an email, Google just did:
      // drop the password and sessions, so whoever signed up with this address (or changed theirs to it) is locked out.
      await User.updateOne({ _id: user._id }, { $set: { googleId: profile.sub }, $unset: { passwordHash: 1 } });
      await Session.deleteMany({ userId: user._id });
      await Reset.deleteMany({ userId: user._id });
    } else if (!user) {
      const role = flow.role || "hiker";
      user = await User.create({ name: String(profile.name || email).slice(0, 80), email, role, googleId: profile.sub, ...(role === "operator" ? { verified: false } : {}) });
    }
    const ticket = newToken();
    await OAuth.create({ tokenHash: tokenHash(ticket), userId: user._id, kind: "ticket", bindHash: flow.bindHash, expiresAt: new Date(Date.now() + 5 * 60000) });
    res.redirect(`${uiOrigin}/#google-ticket=${ticket}`);
  } catch (error) {
    console.error("Google sign-in failed:", error.message);
    res.redirect(`${uiOrigin}/#google-error=failed`);
  }
});
router.post("/google/exchange", limit, async (req, res) => {
  const ticket = req.body?.ticket;
  if (typeof ticket !== "string" || !/^[a-f0-9]{64}$/.test(ticket)) return res.status(400).json({ error: "Invalid Google sign-in ticket." });
  const flow = await OAuth.findOneAndDelete({ tokenHash: tokenHash(ticket), kind: "ticket", bindHash: tokenHash(bindCookie(req)), expiresAt: { $gt: new Date() } });
  if (!flow) return res.status(400).json({ error: "Google sign-in expired. Try again." });
  res.clearCookie(BIND_COOKIE, { path: "/api/auth/google" });
  const user = await User.findById(flow.userId);
  if (!user) return res.status(400).json({ error: "Account unavailable." });
  await issueSession(user, res);
});

// ── The signed-in account ──

router.get("/me", requireAuth, (req, res) => res.json({ user: publicUser(req.user) }));
router.put("/me", requireAuth, requireHikerAccount, async (req, res) => {
  const { name, email } = validateProfile(req.body);
  const emailChanged = email !== req.user.email;
  req.user.set({ name, email });
  // The unique index on email rejects an address another account uses (409).
  await req.user.save();
  // A reset link requested under the old address must not open the account any more.
  if (emailChanged) await Reset.deleteMany({ userId: req.user._id });
  res.json({ user: publicUser(req.user) });
});
router.delete("/me", requireAuth, requireHikerAccount, async (req, res) => {
  const today = manilaToday();
  const bookings = await Booking.find({ hiker: req.user._id, status: "Confirmed" }).populate("trip");
  if (bookings.some((b) => b.trip && tripEndDate(b.trip.date, b.trip.duration) >= today))
    return res.status(409).json({ error: "You have a booking on a trip that hasn't finished. Cancel it, or wait until the trip ends, then delete your account." });
  // Past and cancelled bookings stay for the operator's manifest, which shows "Deleted account".
  await User.deleteOne({ _id: req.user._id });
  await Session.deleteMany({ userId: req.user._id });
  await Reset.deleteMany({ userId: req.user._id });
  res.status(204).end();
});
router.post("/logout", requireAuth, async (req, res) => {
  await Session.deleteOne({ _id: req.session._id });
  res.status(204).end();
});

export default router;
