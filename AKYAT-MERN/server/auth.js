import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const scrypt = promisify(scryptCallback);
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Hikers book trips; operators run them. Like the capstone, a new account is a hiker unless it says otherwise. */
export const ROLES = ["hiker", "operator"];
/** Admins can't sign up; `npm run make-admin` promotes an existing account. */
export const ACCOUNT_ROLES = [...ROLES, "admin"];

/** Accounts made before roles existed were all operator accounts. */
export const roleOf = (user) => (ACCOUNT_ROLES.includes(user?.role) ? user.role : "operator");

/** New operators wait for an admin; operators from before verification existed count as verified. */
export const isVerified = (user) => user?.verified !== false;

function cleanEmail(value) {
  const email = typeof value === "string" ? value.trim().toLowerCase() : "";
  if (email.length > 254 || !emailPattern.test(email)) throw new Error("Enter a valid email address.");
  return email;
}
function cleanName(value) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name || name.length > 80) throw new Error("Enter a name up to 80 characters.");
  return name;
}

/** The account details a hiker can edit. */
export function validateProfile(input) {
  return { name: cleanName(input?.name), email: cleanEmail(input?.email) };
}

export function validateCredentials(input, signup = false) {
  if (!input || typeof input !== "object" || Array.isArray(input))
    throw new Error("Enter your email and password.");
  const email = cleanEmail(input.email);
  const password = input.password;
  if (typeof password !== "string" || password.length < 8 || password.length > 128)
    throw new Error("Password must be 8 to 128 characters.");
  const name = signup ? cleanName(input.name) : "";
  const role = input.role ?? "hiker";
  if (signup && !ROLES.includes(role)) throw new Error("Choose a hiker or operator account.");
  return { email, password, ...(signup ? { name, role } : {}) };
}

export async function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString("hex")}`;
}

export async function verifyPassword(password, stored) {
  if (typeof stored !== "string" || !/^[a-f0-9]{32}:[a-f0-9]{128}$/.test(stored)) return false;
  const [salt, expectedHex] = stored.split(":");
  const actual = await scrypt(password, salt, 64);
  return timingSafeEqual(actual, Buffer.from(expectedHex, "hex"));
}

export const newToken = () => randomBytes(32).toString("hex");
export const tokenHash = (token) => createHash("sha256").update(token).digest("hex");
