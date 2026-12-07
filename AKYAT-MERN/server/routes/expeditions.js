// /api/expeditions: open trips from every operator, which hikers see in Discover. No sign-in needed.
import { Router } from "express";
import { addDays, manilaToday, tripEndDate } from "../validation.js";
import { checkId } from "../middleware/params.js";
import { publicTrip, withOperator } from "../serializers.js";
import Trip from "../models/Trip.js";

const router = Router();
router.param("id", checkId);

// Open trips that haven't ended, soonest first.
router.get("/", async (req, res) => {
  const today = manilaToday();
  const trips = await withOperator(Trip.find({ status: "Open", date: { $gte: addDays(today, -2) } }).sort({ date: 1 }));
  res.json(trips.filter((t) => tripEndDate(t.date, t.duration) >= today).map(publicTrip));
});
router.get("/:id", async (req, res) => {
  const trip = await withOperator(Trip.findOne({ _id: req.params.id, status: "Open" }));
  if (!trip) return res.status(404).json({ error: "This trip isn't open for booking." });
  res.json(publicTrip(trip));
});

export default router;
