import mongoose from "mongoose";

// Route parameter checks, registered with router.param on each router that uses them.

/** `:id` must be a MongoDB ObjectId. */
export const checkId = (req, res, next, id) =>
  mongoose.isObjectIdOrHexString(id) ? next() : res.status(400).json({ error: "Invalid ID." });

/** `:code` must be a trail code. */
export const checkCode = (req, res, next, code) =>
  /^\d{1,4}$/.test(code) ? next() : res.status(400).json({ error: "Invalid trail code." });
