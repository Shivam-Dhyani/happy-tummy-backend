const crypto = require("node:crypto");
const { promisify } = require("node:util");
const Employee = require("../models/Employee");
const scrypt = promisify(crypto.scrypt);
const attempts = new Map();
const WINDOW = 15 * 60 * 1000;

const configured = () =>
  (process.env.WORKSPACE_MANAGER_PASSWORD || "").length >= 12 &&
  (process.env.WORKSPACE_SESSION_SECRET || "").length >= 32;
const safeEqual = (a, b) => {
  const digest = (value) => crypto.createHash("sha256").update(String(value)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
};
const sign = (payload) => crypto.createHmac("sha256", process.env.WORKSPACE_SESSION_SECRET)
  .update(payload).digest("base64url");
const managerVersion = () => sign(process.env.WORKSPACE_MANAGER_PASSWORD);
const issueToken = (session) => {
  const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + 4 * 60 * 60 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
};
const hashPassword = async (password) => {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return salt + ":" + key.toString("hex");
};
const checkPassword = async (password, hash) => {
  // Also derive a key for unknown users to reduce username enumeration.
  const [salt, expected] = (hash || "0123456789abcdef:invalid").split(":");
  const key = await scrypt(password, salt, 64);
  return Boolean(hash) && safeEqual(key.toString("hex"), expected);
};
const validPassword = (value) => typeof value === "string" && value.length >= 12 && value.length <= 128;

function loginLimit(req, res, next) {
  const now = Date.now();
  for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
  const key = req.ip;
  const entry = attempts.get(key) || { count: 0, until: now + WINDOW };
  if (entry.count >= 8 || (!attempts.has(key) && attempts.size >= 10000)) {
    return res.status(429).json({ error: "Too many sign-in attempts. Try again in 15 minutes." });
  }
  entry.count++;
  attempts.set(key, entry);
  next();
}
async function login(req, res) {
  if (!configured()) return res.status(503).json({ error: "Workspace login is being configured. You can still try the demo." });
  const { role, name, password } = req.body || {};
  if (!["manager", "employee"].includes(role) || !validPassword(password)) {
    return res.status(401).json({ error: "Invalid sign-in details." });
  }
  try {
    let session;
    if (role === "manager" && safeEqual(password, process.env.WORKSPACE_MANAGER_PASSWORD)) {
      session = { role, version: managerVersion(), name: "Manager" };
    } else if (role === "employee" && typeof name === "string" && name.length <= 120) {
      const employee = await Employee.findOne({ name: name.trim() })
        .select("+credentialHash +authVersion");
      if (await checkPassword(password, employee?.credentialHash)) {
        session = { role, employeeId: employee.id, name: employee.name, version: employee.authVersion };
      }
    }
    if (!session) return res.status(401).json({ error: "Invalid sign-in details." });
    attempts.delete(req.ip);
    res.set("Cache-Control", "no-store");
    return res.json({ token: issueToken(session), role: session.role, name: session.name, employeeId: session.employeeId });
  } catch (error) {
    console.error("Login failed:", error.name);
    return res.status(503).json({ error: "Workspace temporarily unavailable. Try again." });
  }
}

async function requireAuth(req, res, next) {
  if (!configured()) return res.status(503).json({ error: "Workspace login is being configured." });
  try {
    const token = (req.get("Authorization") || "").match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token || token.length > 2048) throw new Error("Missing token");
    const pieces = token.split(".");
    if (pieces.length !== 2 || !safeEqual(sign(pieces[0]), pieces[1])) throw new Error("Invalid signature");
    const session = JSON.parse(Buffer.from(pieces[0], "base64url").toString("utf8"));
    if (!Number.isFinite(session.exp) || session.exp <= Date.now()) throw new Error("Expired token");
    if (session.role === "manager") {
      if (!safeEqual(session.version, managerVersion())) throw new Error("Revoked manager session");
    } else if (session.role === "employee") {
      const employee = await Employee.findById(session.employeeId).select("+authVersion");
      if (!employee || !employee.authVersion || !safeEqual(employee.authVersion, session.version)) throw new Error("Revoked employee session");
    } else throw new Error("Unknown role");
    req.auth = session;
    res.set("Cache-Control", "no-store");
    next();
  } catch {
    return res.status(401).json({ error: "Please sign in again." });
  }
}
const managerOnly = (req, res, next) => req.auth?.role === "manager"
  ? next() : res.status(403).json({ error: "Manager access required." });

async function setEmployeeAccess(req, res) {
  const { password } = req.body || {};
  if (!validPassword(password)) return res.status(400).json({ error: "Choose a password with 12–128 characters." });
  try {
    const employee = await Employee.findByIdAndUpdate(req.params.id, {
      credentialHash: await hashPassword(password),
      authVersion: crypto.randomBytes(24).toString("hex"),
    }, { new: true });
    if (!employee) return res.status(404).json({ error: "Employee not found." });
    return res.json({ message: "Employee login updated." });
  } catch (error) {
    return res.status(error.name === "CastError" ? 400 : 500).json({ error: "Unable to update access." });
  }
}
module.exports = { configured, loginLimit, login, requireAuth, managerOnly, setEmployeeAccess, hashPassword, checkPassword, issueToken };
