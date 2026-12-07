// /api/reviews: hikers edit or delete their review; admins remove any (moderation).
import { Router } from "express";
import { roleOf } from "../auth.js";
import { validateReview } from "../validation.js";
import { requireAuth, requireHiker } from "../middleware/auth.js";
import { checkId } from "../middleware/params.js";
import { reviewOut } from "../serializers.js";
import Review from "../models/Review.js";

const router = Router();
router.use(requireAuth);
router.param("id", checkId);

router.put("/:id", requireHiker, async (req, res) => {
  const fields = validateReview(req.body);
  const review = await Review.findOneAndUpdate({ _id: req.params.id, hiker: req.user._id }, fields, { new: true, runValidators: true });
  if (!review) return res.status(404).json({ error: "Review not found." });
  res.json(reviewOut(review));
});
router.delete("/:id", async (req, res) => {
  const role = roleOf(req.user);
  if (role !== "hiker" && role !== "admin") return res.status(403).json({ error: "Only the reviewer or an admin can delete a review." });
  const { deletedCount } = await Review.deleteOne({ _id: req.params.id, ...(role === "hiker" ? { hiker: req.user._id } : {}) });
  if (!deletedCount) return res.status(404).json({ error: "Review not found." });
  res.status(204).end();
});

export default router;
