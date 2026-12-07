import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// A one-use, 15-minute password reset link (hashed). MongoDB deletes it when it expires.
const resetSchema = new mongoose.Schema({
  userId: { type: ObjectId, required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});
resetSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("PasswordReset", resetSchema);
