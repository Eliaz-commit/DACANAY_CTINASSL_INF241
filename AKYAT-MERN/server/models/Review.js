import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// One review per booking, written after the trip ends. The operator can reply (and edit the reply).
// trail and operator are copied from the trip, so the review outlives a deleted trip.
const reviewSchema = new mongoose.Schema(
  {
    booking: { type: ObjectId, ref: "Booking", required: true, unique: true },
    trip: { type: ObjectId, ref: "Trip", required: true },
    trail: { type: Number, required: true },
    operator: { type: ObjectId, ref: "User", required: true },
    hiker: { type: ObjectId, ref: "User", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    body: { type: String, required: true, maxLength: 1000 },
    reply: { type: String, maxLength: 1000 },
    repliedAt: Date,
  },
  { timestamps: true },
);
reviewSchema.index({ trail: 1, createdAt: -1 });
reviewSchema.index({ operator: 1, createdAt: -1 });

export default mongoose.model("Review", reviewSchema);
