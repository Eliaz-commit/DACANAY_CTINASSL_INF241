import mongoose from "mongoose";

const { ObjectId } = mongoose.Schema.Types;

// A hiker's seats on a trip, with the name of everyone climbing.
const bookingSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    trip: { type: ObjectId, ref: "Trip", required: true },
    hiker: { type: ObjectId, ref: "User", required: true },
    hikers: { type: [{ type: String, maxLength: 80 }], required: true },
    seats: { type: Number, required: true, min: 1, max: 10 },
    pricePerSeat: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ["Confirmed", "Cancelled"], required: true, default: "Confirmed" },
    cancelledBy: { type: String, enum: ["hiker", "operator", "admin"] },
    cancelledAt: Date,
  },
  { timestamps: true },
);
bookingSchema.index({ hiker: 1, createdAt: -1 });
bookingSchema.index({ trip: 1, createdAt: -1 });

export default mongoose.model("Booking", bookingSchema);
