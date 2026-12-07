// Makes an existing account an admin: npm run make-admin -- you@example.com
// Admins can't sign up through the app, like the capstone's `db:grant --admin`.
import mongoose from "mongoose";

const email = process.argv[2]?.trim().toLowerCase();
if (!email) {
  console.error("Usage: npm run make-admin -- you@example.com");
  process.exit(1);
}
await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/akyat_activity", { serverSelectionTimeoutMS: 5000 });
const { matchedCount } = await mongoose.connection.collection("users").updateOne({ email }, { $set: { role: "admin" }, $unset: { verified: "" } });
console.log(matchedCount ? `${email} is now an admin. Sign in again to open the admin pages.` : `No account uses ${email}. Sign up in the app first.`);
await mongoose.disconnect();
process.exitCode = matchedCount ? 0 : 1;
