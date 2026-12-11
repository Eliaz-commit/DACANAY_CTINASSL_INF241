// /api/bookings: a hiker's bookings, cancelling them, and reviewing a finished trip.
import { Router } from "express";
import { randomBytes } from "node:crypto";
import { MAX_PARTY, manilaToday, tripEndDate, validateBooking, validateReview } from "../validation.js";
import { requireAuth, requireHiker } from "../middleware/auth.js";
import { checkId } from "../middleware/params.js";
import { hikerBooking, populateTrip, reviewOut, withReviews } from "../serializers.js";
import Booking from "../models/Booking.js";
import Review from "../models/Review.js";
import Trip from "../models/Trip.js";

const router = Router();
router.use(requireAuth, requireHiker);
router.param("id", checkId);

const newReference = () => {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return "AKY-" + [...randomBytes(6)].map((b) => alphabet[b % alphabet.length]).join("");
};

router.post("/", async (req, res) => {
  const { tripId, hikers, seats } = validateBooking(req.body);
  const today = manilaToday();
  // Take the seats in one atomic update: it only matches while the trip is open, hasn't
  // started, and still has room, so two hikers can never both get the last seat.
  const trip = await Trip.findOneAndUpdate(
    { _id: tripId, status: "Open", date: { $gt: today }, $expr: { $lte: [{ $add: ["$booked", seats] }, "$capacity"] } },
    { $inc: { booked: seats } },
    { new: true },
  );
  if (!trip) {
    const current = await Trip.findOne({ _id: tripId, status: "Open" });
    if (!current) return res.status(404).json({ error: "This trip isn't open for booking." });
    if (current.date <= today) return res.status(409).json({ error: "Booking has closed for this trip." });
    const left = current.capacity - current.booked;
    return res.status(409).json({ error: left > 0 ? `Only ${left} ${left === 1 ? "seat is" : "seats are"} left on this trip.` : "This trip is full." });
  }
  let booking;
  try {
    booking = await Booking.create({ reference: newReference(), trip: trip._id, hiker: req.user._id, hikers, seats, pricePerSeat: trip.price, total: trip.price * seats });
  } catch (error) {
    await Trip.updateOne({ _id: trip._id }, { $inc: { booked: -seats } });
    throw error;
  }
  // One hiker holds at most MAX_PARTY seats on a trip, so one account can't take every seat. Counted after
  // the insert, so parallel requests can't all slip past; if they collide, they all roll back.
  const held = await Booking.find({ trip: trip._id, hiker: req.user._id, status: "Confirmed" }).select("seats");
  if (held.reduce((sum, b) => sum + b.seats, 0) > MAX_PARTY) {
    await Booking.deleteOne({ _id: booking._id });
    await Trip.updateOne({ _id: trip._id, booked: { $gte: seats } }, { $inc: { booked: -seats } });
    return res.status(409).json({ error: `You can hold up to ${MAX_PARTY} seats on one trip.` });
  }
  await booking.populate(populateTrip);
  res.status(201).json(hikerBooking(booking));
});
router.get("/", async (req, res) => {
  const bookings = await Booking.find({ hiker: req.user._id }).sort({ createdAt: -1 }).populate(populateTrip);
  res.json(await withReviews(bookings));
});
router.get("/:id", async (req, res) => {
  const booking = await Booking.findOne({ _id: req.params.id, hiker: req.user._id }).populate(populateTrip);
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  res.json((await withReviews([booking]))[0]);
});
router.post("/:id/cancel", async (req, res) => {
  const current = await Booking.findOne({ _id: req.params.id, hiker: req.user._id }).populate("trip");
  if (!current) return res.status(404).json({ error: "Booking not found." });
  if (current.status !== "Confirmed") return res.status(409).json({ error: "This booking is already cancelled." });
  if (current.trip && current.trip.date <= manilaToday())
    return res.status(409).json({ error: "This trip has started, so the booking can't be cancelled here." });
  // Only one request can flip it from Confirmed, so the seats are released once.
  const booking = await Booking.findOneAndUpdate(
    { _id: current._id, status: "Confirmed" },
    { status: "Cancelled", cancelledBy: "hiker", cancelledAt: new Date() },
    { new: true },
  );
  if (!booking) return res.status(409).json({ error: "This booking is already cancelled." });
  await Trip.updateOne({ _id: booking.trip, booked: { $gte: booking.seats } }, { $inc: { booked: -booking.seats } });
  await booking.populate(populateTrip);
  res.json(hikerBooking(booking));
});

router.post("/:id/review", async (req, res) => {
  const fields = validateReview(req.body);
  const booking = await Booking.findOne({ _id: req.params.id, hiker: req.user._id }).populate({ path: "trip", select: "+owner" });
  if (!booking) return res.status(404).json({ error: "Booking not found." });
  if (booking.status !== "Confirmed" || !booking.trip)
    return res.status(409).json({ error: "Only trips you went on can be reviewed." });
  if (tripEndDate(booking.trip.date, booking.trip.duration) >= manilaToday())
    return res.status(409).json({ error: "You can review this trip once it ends." });
  // The unique index on booking turns a second review into a 409.
  const review = await Review.create({
    booking: booking._id,
    trip: booking.trip._id,
    trail: booking.trip.trail,
    operator: booking.trip.owner,
    hiker: req.user._id,
    ...fields,
  });
  res.status(201).json(reviewOut(review));
});

export default router;
