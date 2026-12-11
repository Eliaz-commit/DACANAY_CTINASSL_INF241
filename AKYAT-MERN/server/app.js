// The Express app: shared middleware, one router per area, and the error handler.
import express from "express";
import adminRoutes from "./routes/admin.js";
import authRoutes from "./routes/auth.js";
import bookingRoutes from "./routes/bookings.js";
import expeditionRoutes from "./routes/expeditions.js";
import operatorRoutes from "./routes/operator.js";
import reviewRoutes from "./routes/reviews.js";
import trailRoutes from "./routes/trails.js";
import tripRoutes from "./routes/trips.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "16kb" }));
// Local classroom API. The token is also usable by Postman without browser Origin headers.
app.use("/api", (req, res, next) => {
  // JSON only: never sniffed, framed, cached, or given a Referer (the Google callback URL carries a code).
  res.set({
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "default-src 'none'; frame-ancestors 'none'",
    "Referrer-Policy": "no-referrer",
  });
  if (req.headers.origin && !["http://127.0.0.1:5180", "http://localhost:5180"].includes(req.headers.origin))
    return res.status(403).json({ error: "This local activity accepts requests only from its local UI." });
  next();
});

app.use("/api/auth", authRoutes); // everyone
app.use("/api/trails", trailRoutes); // public
app.use("/api/expeditions", expeditionRoutes); // public
app.use("/api/bookings", bookingRoutes); // hikers
app.use("/api/reviews", reviewRoutes); // hikers and admins
app.use("/api/trips", tripRoutes); // operators
app.use("/api/operator", operatorRoutes); // operators
app.use("/api/admin", adminRoutes); // admins

app.use("/api", (req, res) => res.status(404).json({ error: "Not found." }));
// Express 5 sends errors thrown in async routes here. Validation errors are 400, duplicate keys 409.
app.use((error, req, res, next) => {
  const expected = error.name === "ValidationError" || error.constructor === Error || error.type === "entity.parse.failed";
  const duplicate = error.code === 11000;
  res.status(error.type === "entity.too.large" ? 413 : duplicate ? 409 : expected ? 400 : 500).json({
    error: duplicate
      ? error.keyPattern?.email
        ? "An account with this email already exists."
        : error.keyPattern?.booking
          ? "You already reviewed this trip. Edit your review instead."
          : "That conflicted with another request. Try again."
      : expected
        ? error.message
        : "The database request failed. Check the API server and try again.",
  });
});

export default app;
