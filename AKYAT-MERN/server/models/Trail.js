import mongoose from "mongoose";

// The trail catalog. Trips refer to a trail by its numeric code, which is never reused.
const trailSchema = new mongoose.Schema(
  {
    code: { type: Number, required: true, unique: true, min: 0 },
    name: { type: String, required: true, maxLength: 60 },
    route: { type: String, required: true, maxLength: 60 },
    location: { type: String, required: true, maxLength: 80 },
    province: { type: String, required: true, maxLength: 40 },
    masl: { type: Number, required: true, min: 1, max: 9000 },
    level: { type: Number, required: true, min: 1, max: 9 },
    typicalDays: { type: Number, required: true, min: 1, max: 3 },
    image: { type: String, default: null },
    description: { type: String, required: true, maxLength: 400 },
  },
  { timestamps: true },
);

export default mongoose.model("Trail", trailSchema);
