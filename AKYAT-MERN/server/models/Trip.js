import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// An operator's scheduled climb. The UI calls it an expedition.
const tripSchema = new mongoose.Schema(
  {
    owner: { type: ObjectId, ref: "User", required: true, select: false },
    title: { type: String, required: true, maxLength: 100 },
    // The trail's code (Trail.code). Trails in use can't be deleted.
    trail: { type: Number, required: true, min: 0 },
    date: { type: String, required: true },
    duration: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    capacity: { type: Number, required: true, min: 1, max: 500 },
    // Seats taken by confirmed bookings. Only the booking routes change it, and always with $inc.
    booked: { type: Number, required: true, min: 0, default: 0 },
    status: { type: String, enum: ["Draft", "Open", "Cancelled"], required: true },
    meeting: { type: String, required: true, maxLength: 160 },
    notes: { type: String, maxLength: 2000 },
  },
  { timestamps: true },
);
tripSchema.index({ owner: 1, date: 1 });
tripSchema.index({ status: 1, date: 1 });

export default mongoose.model("Trip", tripSchema);
