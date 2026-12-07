// How each record is shaped in API responses: only the fields the caller may see.
import { isVerified, roleOf } from "./auth.js";
import Review from "./models/Review.js";

export const publicUser = (user) => ({
  id: String(user._id),
  name: user.name,
  email: user.email,
  role: roleOf(user),
  ...(roleOf(user) === "operator" ? { verified: isVerified(user) } : {}),
});

export const trailOut = (t, stats) => ({
  code: t.code,
  name: t.name,
  route: t.route,
  location: t.location,
  province: t.province,
  masl: t.masl,
  level: t.level,
  typicalDays: t.typicalDays,
  image: t.image ?? null,
  description: t.description,
  rating: stats ? Math.round(stats.avg * 10) / 10 : null,
  reviews: stats?.count ?? 0,
});

export const reviewOut = (r) => ({
  id: String(r._id),
  rating: r.rating,
  body: r.body,
  reply: r.reply ?? null,
  repliedAt: r.repliedAt ?? null,
  createdAt: r.createdAt,
  trail: r.trail,
  // Populated only where the caller may see them; null after the hiker deleted their account.
  hiker: r.populated("hiker") ? (r.hiker?.name ?? null) : undefined,
  trip: r.populated("trip") && r.trip ? { id: String(r.trip._id), title: r.trip.title, date: r.trip.date } : undefined,
  operator: r.populated("operator") ? (r.operator?.name ?? null) : undefined,
});

/** A trip as hikers see it, with its operator's name. */
export const publicTrip = (trip) => ({
  id: String(trip._id),
  title: trip.title,
  trail: trip.trail,
  date: trip.date,
  duration: trip.duration,
  price: trip.price,
  capacity: trip.capacity,
  booked: trip.booked,
  status: trip.status,
  meeting: trip.meeting,
  notes: trip.notes ?? "",
  operator: trip.owner?.name ?? "AkyatPH operator",
});
/** Adds the operator's name to a trip query. */
export const withOperator = (query) => query.select("+owner").populate("owner", "name");
/** Populates a booking's trip and that trip's operator. */
export const populateTrip = { path: "trip", select: "+owner", populate: { path: "owner", select: "name" } };

/** A trip as its operator sees it. */
export const tripOut = (trip) => {
  // `owner` is select:false on reads, but create() returns it; drop it so every response matches.
  const { _id, __v, owner, ...data } = trip.toObject();
  return { ...data, id: String(_id) };
};

/** A booking as the hiker who made it sees it. */
export const hikerBooking = (b, review = null) => ({
  id: String(b._id),
  reference: b.reference,
  hikers: b.hikers,
  seats: b.seats,
  pricePerSeat: b.pricePerSeat,
  total: b.total,
  status: b.status,
  cancelledBy: b.cancelledBy ?? null,
  createdAt: b.createdAt,
  // Null when the operator deleted the trip after it was cancelled.
  trip: b.trip ? publicTrip(b.trip) : null,
  review: review && reviewOut(review),
});
/** Each booking with the hiker's review of it, if any. */
export async function withReviews(bookings) {
  const reviews = await Review.find({ booking: { $in: bookings.map((b) => b._id) } });
  const byBooking = new Map(reviews.map((r) => [String(r.booking), r]));
  return bookings.map((b) => hikerBooking(b, byBooking.get(String(b._id))));
}

/** A booking as the operator (manifest) or an admin sees it. */
export const operatorBooking = (b) => ({
  id: String(b._id),
  reference: b.reference,
  hikers: b.hikers,
  seats: b.seats,
  total: b.total,
  status: b.status,
  cancelledBy: b.cancelledBy ?? null,
  createdAt: b.createdAt,
  bookedBy: b.hiker ? { name: b.hiker.name, email: b.hiker.email } : null,
  trip: b.trip?.title ? { id: String(b.trip._id), title: b.trip.title, date: b.trip.date } : undefined,
});
