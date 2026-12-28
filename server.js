require("dotenv").config();
const express = require("express");
const cors = require("cors");
const { connectDB, isReady } = require("./config/db");
const { login, loginLimit, requireAuth, configured, registrationEnabled, readSession, registerLimit, register, changePassword, passwordLimit, passwordReady, logout } = require("./middleware/auth");

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
const allowedOrigins = new Set([
  "https://happy-tummy-app.netlify.app",
  "https://dev-happy-tummy-app.netlify.app",
  ...(process.env.CORS_ORIGINS || "").split(",").map((origin) => origin.trim()).filter(Boolean),
]);
if (process.env.NODE_ENV !== "production") {
  allowedOrigins.add("http://localhost:5173");
  allowedOrigins.add("http://localhost:4173");
}
app.use(cors({ origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)) }));
// All API responses are private. Browser cookie requests must carry a custom header
// and, if a browser Origin is supplied, come from one of our own frontend origins.
app.use("/api", (req,res,next)=>{
  res.set("Cache-Control","no-store");
  const origin=req.get("Origin");
  if(origin && !allowedOrigins.has(origin)) return res.status(403).json({error:"Origin not allowed."});
  next();
});
app.use(express.json({ limit: "100kb" }));
app.get("/", (_req, res) => res.json({ service: "Happy Tummy API", status: "running" }));
app.get("/health", (_req, res) => res.status(isReady() ? 200 : 503).json({ status: isReady() ? "ready" : "unavailable", database: isReady() ? "connected" : "connecting", workspaceConfigured: configured(), registrationEnabled: registrationEnabled() }));
app.use("/api", (_req, res, next) => isReady() ? next() : res.status(503).json({ error: "Database unavailable. Please try again shortly." }));
app.post("/api/auth/login", loginLimit, login);
app.post("/api/auth/register", registerLimit, register);
app.post("/api/auth/accept-invitation", passwordLimit, require("./services/invitations").accept);
app.use("/api", requireAuth);
app.get("/api/auth/session",readSession);
app.post("/api/auth/change-password", passwordLimit, changePassword);
app.post("/api/auth/logout", logout);
app.use("/api", passwordReady);
app.use("/api/employees", require("./routes/employeeRoutes"));
app.use("/api/tiffin", require("./routes/tiffinRoutes"));
app.use("/api/vegetables", require("./routes/vegetableRoutes"));
app.use((_req, res) => res.status(404).json({ error: "Not found." }));
app.use((error, _req, res, _next) => {
  console.error("Request failed:", error.name);
  res.status(error.status === 400 ? 400 : 500).json({ error: "Unable to process request." });
});
if (require.main === module) {
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => { console.log(`Server running on port ${PORT}`); });
  connectDB();
}
module.exports = app;
