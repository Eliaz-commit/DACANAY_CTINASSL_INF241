import mongoose from "mongoose";
import { ACCOUNT_ROLES } from "../auth.js";

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxLength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true },
    // No default: accounts from before roles existed read as operators (see roleOf).
    role: { type: String, enum: ACCOUNT_ROLES },
    // Operators only: false until an admin verifies them. Missing means an operator from before verification.
    verified: Boolean,
    passwordHash: { type: String, select: false },
    googleId: { type: String, unique: true, sparse: true, select: false },
  },
  { timestamps: true },
);

export default mongoose.model("User", userSchema);
