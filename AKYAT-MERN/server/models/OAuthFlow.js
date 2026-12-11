import mongoose from "mongoose";
import { ROLES } from "../auth.js";

const { ObjectId } = mongoose.Schema.Types;

// Google sign-in state: the "state" sent to Google, then the one-use ticket the UI exchanges for a session.
const oauthSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  userId: ObjectId,
  role: { type: String, enum: ROLES },
  kind: { type: String, required: true },
  // Hash of the cookie set at /google/start; the callback and the ticket exchange require it.
  bindHash: { type: String, required: true },
  expiresAt: { type: Date, required: true },
});
oauthSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("OAuthFlow", oauthSchema);
