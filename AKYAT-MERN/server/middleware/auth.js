import { roleOf, tokenHash } from "../auth.js";
import Session from "../models/Session.js";
import User from "../models/User.js";

/** Lets the request through only with a valid `Authorization: Bearer <token>`; sets req.user and req.session. */
export async function requireAuth(req, res, next) {
  const match = /^Bearer ([a-f0-9]{64})$/.exec(req.get("Authorization") || "");
  if (!match) return res.status(401).json({ error: "Sign in to continue." });
  const session = await Session.findOne({ tokenHash: tokenHash(match[1]), expiresAt: { $gt: new Date() } });
  if (!session) return res.status(401).json({ error: "Session expired. Sign in again." });
  const user = await User.findById(session.userId);
  if (!user) return res.status(401).json({ error: "Session expired. Sign in again." });
  req.user = user;
  req.session = session;
  next();
}

const requireRole = (role, message) => (req, res, next) =>
  roleOf(req.user) === role ? next() : res.status(403).json({ error: message });
export const requireOperator = requireRole("operator", "Only operator accounts can manage expeditions.");
export const requireHikerAccount = requireRole("hiker", "Only hiker accounts can be edited or deleted here.");
export const requireHiker = requireRole("hiker", "Only hiker accounts can book trips. Sign in with a hiker account.");
export const requireAdmin = requireRole("admin", "Only admin accounts can open the admin pages.");
