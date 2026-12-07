// /api/admin: platform overview, operator verification, the trail catalog, all bookings, and reviews.
import { Router } from "express";
import { manilaToday, validateTrail } from "../validation.js";
import { requireAdmin, requireAuth } from "../middleware/auth.js";
import { checkCode, checkId } from "../middleware/params.js";
import { operatorBooking, publicUser, reviewOut, trailOut } from "../serializers.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Trail from "../models/Trail.js";
import Trip from "../models/Trip.js";
import User from "../models/User.js";

const router = Router();
router.use(requireAuth, requireAdmin);
router.param("id", checkId);
router.param("code", checkCode);

// Accounts from before roles existed are operators too (see roleOf).
const operatorAccounts = { $or: [{ role: "operator" }, { role: { $exists: false } }] };

router.get("/overview", async (req, res) => {
  const [hikers, operators, pending, trips, openTrips, bookings, confirmed, value, reviews, trailCount] = await Promise.all([
    User.countDocuments({ role: "hiker" }),
    User.countDocuments(operatorAccounts),
    User.countDocuments({ role: "operator", verified: false }),
    Trip.countDocuments(),
    Trip.countDocuments({ status: "Open", date: { $gte: manilaToday() } }),
    Booking.countDocuments(),
    Booking.countDocuments({ status: "Confirmed" }),
    Booking.aggregate([{ $match: { status: "Confirmed" } }, { $group: { _id: null, total: { $sum: "$total" } } }]),
    Review.countDocuments(),
    Trail.countDocuments(),
  ]);
  res.json({ hikers, operators, pending, trips, openTrips, bookings, confirmed, bookingsValue: value[0]?.total ?? 0, reviews, trails: trailCount });
});

// ── Operators ──

router.get("/operators", async (req, res) => {
  const [operators, counts] = await Promise.all([
    User.find(operatorAccounts).sort({ createdAt: -1 }),
    Trip.aggregate([{ $group: { _id: "$owner", trips: { $sum: 1 } } }]),
  ]);
  const byOwner = new Map(counts.map((c) => [String(c._id), c.trips]));
  res.json(operators.map((u) => ({ ...publicUser(u), createdAt: u.createdAt, trips: byOwner.get(String(u._id)) ?? 0 })));
});
router.put("/operators/:id", async (req, res) => {
  if (typeof req.body?.verified !== "boolean") return res.status(400).json({ error: "Send verified: true or false." });
  const user = await User.findOneAndUpdate({ _id: req.params.id, ...operatorAccounts }, { role: "operator", verified: req.body.verified }, { new: true });
  if (!user) return res.status(404).json({ error: "Operator not found." });
  res.json(publicUser(user));
});

// ── Trail catalog ──

router.post("/trails", async (req, res) => {
  const fields = validateTrail(req.body);
  // Codes are never reused, so a trip can't end up pointing at a different trail. Two admins
  // adding at once collide on the unique index and get a 409.
  const last = await Trail.findOne().sort({ code: -1 });
  const trail = await Trail.create({ ...fields, code: last ? last.code + 1 : 0 });
  res.status(201).json(trailOut(trail));
});
router.put("/trails/:code", async (req, res) => {
  const trail = await Trail.findOneAndUpdate({ code: Number(req.params.code) }, validateTrail(req.body), { new: true, runValidators: true });
  if (!trail) return res.status(404).json({ error: "Trail not found." });
  res.json(trailOut(trail));
});
router.delete("/trails/:code", async (req, res) => {
  const code = Number(req.params.code);
  const used = await Trip.countDocuments({ trail: code });
  if (used) return res.status(409).json({ error: `${used} ${used === 1 ? "expedition uses" : "expeditions use"} this trail, so it can't be deleted.` });
  const { deletedCount } = await Trail.deleteOne({ code });
  if (!deletedCount) return res.status(404).json({ error: "Trail not found." });
  res.status(204).end();
});

// ── Bookings and reviews ──

router.get("/bookings", async (req, res) => {
  const bookings = await Booking.find()
    .sort({ createdAt: -1 })
    .limit(200)
    .populate("hiker", "name email")
    .populate({ path: "trip", select: "+owner title date", populate: { path: "owner", select: "name" } });
  res.json(bookings.map((b) => ({ ...operatorBooking(b), operator: b.trip?.owner?.name ?? null })));
});
// An admin can cancel any confirmed booking (the capstone's refund flow, without payments).
router.post("/bookings/:id/cancel", async (req, res) => {
  const booking = await Booking.findOneAndUpdate(
    { _id: req.params.id, status: "Confirmed" },
    { status: "Cancelled", cancelledBy: "admin", cancelledAt: new Date() },
    { new: true },
  );
  if (!booking) return res.status(409).json({ error: "This booking doesn't exist or is already cancelled." });
  await Trip.updateOne({ _id: booking.trip, booked: { $gte: booking.seats } }, { $inc: { booked: -booking.seats } });
  res.json({ id: String(booking._id), status: booking.status, cancelledBy: "admin" });
});

router.get("/reviews", async (req, res) => {
  const reviews = await Review.find().sort({ createdAt: -1 }).limit(200).populate("hiker", "name").populate("trip", "title date").populate("operator", "name");
  res.json(reviews.map(reviewOut));
});

export default router;
