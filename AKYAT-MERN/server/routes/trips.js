// /api/trips: an operator's own trips (create, read, update, delete) and each trip's manifest.
import { Router } from "express";
import { isVerified } from "../auth.js";
import { validateTrip } from "../validation.js";
import { requireAuth, requireOperator } from "../middleware/auth.js";
import { checkId } from "../middleware/params.js";
import { operatorBooking, tripOut } from "../serializers.js";
import Booking from "../models/Booking.js";
import Trail from "../models/Trail.js";
import Trip from "../models/Trip.js";

const router = Router();
router.use(requireAuth, requireOperator);
router.param("id", checkId);

const UNVERIFIED = "An admin has to verify your operator account before you can publish. Save it as a draft for now.";

router.get("/", async (req, res) => res.json((await Trip.find({ owner: req.user._id }).sort({ date: 1 })).map(tripOut)));
router.post("/", async (req, res) => {
  // Seats are only ever taken by bookings, so a new trip starts empty whatever the client sent.
  const { booked, ...fields } = validateTrip({ ...req.body, booked: 0 });
  if (fields.status === "Open" && !isVerified(req.user)) return res.status(403).json({ error: UNVERIFIED });
  if (!(await Trail.exists({ code: fields.trail }))) return res.status(400).json({ error: "Choose a trail from the catalog." });
  res.status(201).json(tripOut(await Trip.create({ ...fields, booked: 0, owner: req.user._id })));
});
router.put("/:id", async (req, res) => {
  const { booked, ...fields } = validateTrip({ ...req.body, booked: 0 });
  const current = await Trip.findOne({ _id: req.params.id, owner: req.user._id });
  if (!current) return res.status(404).json({ error: "This trip no longer exists. Reload the workspace." });
  if (fields.status === "Open" && current.status !== "Open" && !isVerified(req.user)) return res.status(403).json({ error: UNVERIFIED });
  if (fields.trail !== current.trail && !(await Trail.exists({ code: fields.trail })))
    return res.status(400).json({ error: "Choose a trail from the catalog." });
  if (fields.status === "Draft" && current.status === "Open" && current.booked > 0)
    return res.status(409).json({ error: "This expedition has bookings, so it can't go back to draft. Cancel it instead." });
  // The capacity check is part of the update, so a booking that lands meanwhile can't be squeezed out.
  const trip = await Trip.findOneAndUpdate(
    { _id: current._id, owner: req.user._id, booked: { $lte: fields.capacity } },
    fields,
    { new: true, runValidators: true },
  );
  if (!trip) {
    const latest = await Trip.findById(current._id);
    return res.status(409).json({ error: `Seats can't go below the ${latest?.booked ?? current.booked} already booked.` });
  }
  // Cancelling the trip cancels its bookings and frees the seats. The status changed first,
  // and bookings need an open trip, so no new booking can land in between.
  if (fields.status === "Cancelled" && current.status !== "Cancelled") {
    await Booking.updateMany(
      { trip: trip._id, status: "Confirmed" },
      { status: "Cancelled", cancelledBy: "operator", cancelledAt: new Date() },
    );
    trip.booked = 0;
    await trip.save();
  }
  res.json(tripOut(trip));
});
router.delete("/:id", async (req, res) => {
  const trip = await Trip.findOne({ _id: req.params.id, owner: req.user._id });
  if (!trip) return res.status(404).json({ error: "This trip no longer exists." });
  if (await Booking.exists({ trip: trip._id, status: "Confirmed" }))
    return res.status(409).json({ error: "This expedition has confirmed bookings. Cancel it first." });
  await Trip.deleteOne({ _id: trip._id });
  res.status(204).end();
});

// The manifest: everyone who booked one of the operator's trips.
router.get("/:id/bookings", async (req, res) => {
  const trip = await Trip.exists({ _id: req.params.id, owner: req.user._id });
  if (!trip) return res.status(404).json({ error: "This trip no longer exists." });
  const bookings = await Booking.find({ trip: req.params.id }).sort({ createdAt: 1 }).populate("hiker", "name email");
  res.json(bookings.map(operatorBooking));
});

export default router;
