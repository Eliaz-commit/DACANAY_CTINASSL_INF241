// Starts the API: connect to MongoDB, add the trail catalog to a new database, then listen.
import mongoose from "mongoose";
import { trails as seedTrails } from "../src/data.js";
import app from "./app.js";
import Trail from "./models/Trail.js";

try {
  await mongoose.connect(process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/akyat_activity", {
    serverSelectionTimeoutMS: 5000,
  });
  // A new database gets the capstone's trail catalog; admins manage it from then on.
  if (!(await Trail.estimatedDocumentCount())) {
    await Trail.insertMany(seedTrails.map((trail, code) => ({ ...trail, code })));
    console.log(`Added ${seedTrails.length} trails to the catalog.`);
  }
  app.listen(Number(process.env.PORT || 4100), "127.0.0.1", () =>
    console.log("AKYAT PH API ready at http://127.0.0.1:" + (process.env.PORT || 4100)),
  );
} catch {
  console.error("MongoDB connection failed. Start MongoDB and set MONGODB_URI in .env. Demo UI remains available.");
  process.exitCode = 1;
}
