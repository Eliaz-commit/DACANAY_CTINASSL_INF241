// /api/trails: the public trail catalog and each trail's reviews.
import { Router } from "express";
import { checkCode } from "../middleware/params.js";
import { reviewOut, trailOut } from "../serializers.js";
import Review from "../models/Review.js";
import Trail from "../models/Trail.js";

const router = Router();
router.param("code", checkCode);

// Every trail, with its average rating and review count.
router.get("/", async (req, res) => {
  const [list, stats] = await Promise.all([
    Trail.find().sort({ code: 1 }),
    Review.aggregate([{ $group: { _id: "$trail", avg: { $avg: "$rating" }, count: { $sum: 1 } } }]),
  ]);
  const byCode = new Map(stats.map((s) => [s._id, s]));
  res.json(list.map((t) => trailOut(t, byCode.get(t.code))));
});
router.get("/:code/reviews", async (req, res) => {
  const reviews = await Review.find({ trail: Number(req.params.code) })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate("hiker", "name")
    .populate("operator", "name");
  // Other hikers see a reviewer's first name only.
  res.json(reviews.map((r) => ({ ...reviewOut(r), hiker: r.hiker?.name.split(" ")[0] ?? "Former hiker" })));
});

export default router;
