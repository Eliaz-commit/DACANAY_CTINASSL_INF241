import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// A signed-in browser or Postman client. Only the token's hash is stored; MongoDB deletes it when it expires.
const sessionSchema = new mongoose.Schema({
  userId: { type: ObjectId, ref: "User", required: true },
  tokenHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.model("Session", sessionSchema);
