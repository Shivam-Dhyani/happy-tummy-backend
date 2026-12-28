const mongoose = require("mongoose");

// Keep health and login endpoints responsive during Atlas cold starts/outages.
mongoose.set("bufferCommands", false);
let retry;
async function connectDB() {
  if (!process.env.MONGO_URI) {
    console.error("MONGO_URI is not configured");
    return;
  }
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log("MongoDB connected");
  } catch (error) {
    console.error("MongoDB connection failed:", error.name, error.code || "");
    // Retry initial connection; Mongoose manages reconnects after a successful connection.
    retry = setTimeout(connectDB, 15000);
    retry.unref();
  }
}
function isReady() { return mongoose.connection.readyState === 1; }
module.exports = { connectDB, isReady };
