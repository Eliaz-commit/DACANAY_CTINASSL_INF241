// /api/operator: the live bookings feed and reviews across all of an operator's trips.
import { Router } from "express";
import { requireAuth, requireOperator } from "../middleware/auth.js";
import { checkId } from "../middleware/params.js";
import { operatorBooking, reviewOut } from "../serializers.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Trip from "../models/Trip.js";

const router = Router();
router.use(requireAuth, requireOperator);
router.param("id", checkId);

// The newest bookings across all of the operator's trips, for the overview's live feed.
router.get("/bookings", async (req, res) => {
  const trips = await Trip.find({ owner: req.user._id }).select("_id");
  const bookings = await Booking.find({ trip: { $in: trips.map((t) => t._id) } })
    .sort({ createdAt: -1 })
    .limit(8)
    .populate("hiker", "name email")
    .populate("trip", "title date");
  res.json(bookings.map(operatorBooking));
});

// Reviews of the operator's trips, newest first, and the operator's reply.
router.get("/reviews", async (req, res) => {
  const reviews = await Review.find({ operator: req.user._id }).sort({ createdAt: -1 }).populate("hiker", "name").populate("trip", "title date");
  res.json(reviews.map(reviewOut));
});
router.put("/reviews/:id/reply", async (req, res) => {
  const reply = typeof req.body?.reply === "string" ? req.body.reply.trim() : null;
  if (reply === null || reply.length > 1000) return res.status(400).json({ error: "Enter a reply up to 1000 characters, or leave it empty to remove it." });
  const review = await Review.findOneAndUpdate(
    { _id: req.params.id, operator: req.user._id },
    reply ? { reply, repliedAt: new Date() } : { $unset: { reply: 1, repliedAt: 1 } },
    { new: true },
  )
    .populate("hiker", "name")
    .populate("trip", "title date");
  if (!review) return res.status(404).json({ error: "Review not found." });
  res.json(reviewOut(review));
});

export default router;
