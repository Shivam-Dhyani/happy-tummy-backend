const crypto = require("node:crypto");
const { promisify } = require("node:util");
const Employee = require("../models/Employee");
const Account = require("../models/Account");
const Company = require("../models/Company");
const accounts = require("../services/accounts");
const scrypt = promisify(crypto.scrypt);
const WINDOW = 15 * 60 * 1000;
const sessionConfigured = () => (process.env.WORKSPACE_SESSION_SECRET || "").length >= 32;
const legacyConfigured = () => sessionConfigured() && (process.env.WORKSPACE_MANAGER_PASSWORD || "").length >= 12;
const configured = sessionConfigured;
const registrationEnabled = () => sessionConfigured() && process.env.ENABLE_COMPANY_REGISTRATION === "true";
const safeEqual = (a, b) => {
  const digest = value => crypto.createHash("sha256").update(String(value)).digest();
  return crypto.timingSafeEqual(digest(a), digest(b));
};
const sign = payload => crypto.createHmac("sha256", process.env.WORKSPACE_SESSION_SECRET).update(payload).digest("base64url");
const managerVersion = () => sign(process.env.WORKSPACE_MANAGER_PASSWORD);
const issueToken = session => {
  const payload = Buffer.from(JSON.stringify({ ...session, exp: Date.now() + 4 * 60 * 60 * 1000 })).toString("base64url");
  return payload + "." + sign(payload);
};
const hashPassword = async password => {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return salt + ":" + key.toString("hex");
};
const checkPassword = async (password, hash) => {
  const [salt, expected] = (hash || "0123456789abcdef:invalid").split(":");
  const key = await scrypt(password, salt, 64);
  return Boolean(hash) && safeEqual(key.toString("hex"), expected);
};
const validPassword = value => typeof value === "string" && value.length >= 12 && value.length <= 128;
function limiter(max, duration, message) {
  const attempts = new Map();
  return (req, res, next) => {
    const now = Date.now();
    for (const [key, value] of attempts) if (value.until <= now) attempts.delete(key);
    const key = req.ip;
    const entry = attempts.get(key) || { count: 0, until: now + duration };
    if (entry.count >= max || (!attempts.has(key) && attempts.size >= 10000)) return res.status(429).json({ error: message });
    entry.count++; attempts.set(key, entry); next();
  };
}
const loginLimit = limiter(30, WINDOW, "Too many sign-in attempts. Try again in 15 minutes.");
const registerLimit = limiter(8, 60 * 60 * 1000, "Too many registration attempts. Try again later.");
const passwordLimit = limiter(25, WINDOW, "Too many password attempts. Try again later.");

async function accountSession(account) {
  const company = await Company.findById(account.companyId).select("name adminAccountId");
  if (!company || (account.role === "manager" && String(company.adminAccountId) !== account.id)) throw new Error("Invalid company binding");
  if (account.role === "employee" && !(await Employee.exists({ _id:account.employeeId, companyId:company._id }))) throw new Error("Invalid employee binding");
  return { accountId:account.id, companyId:company.id, companyName:company.name, role:account.role, name:account.name, email:account.email, employeeId:account.employeeId ? String(account.employeeId) : undefined, version:account.authVersion, mustChangePassword:account.mustChangePassword };
}
function sendSession(res, session) {
  res.set("Cache-Control", "no-store");
  // Include only fields required by the interface; version never sent independently.
  const {role,name,email,companyName,companyId,employeeId,mustChangePassword} = session;
  return res.json({ token:issueToken(session.accountId ? {accountId:session.accountId,version:session.version} : session), role,name,email,companyName,companyId,employeeId,mustChangePassword:!!mustChangePassword });
}
async function login(req, res) {
  if (!configured()) return res.status(503).json({ error: "Workspace login is being configured. Try the demo." });
  const { email, password, role, name } = req.body || {};
  if (!validPassword(password)) return res.status(401).json({ error: "Invalid email or password." });
  try {
    if (typeof email === "string") {
      const normalized = accounts.normalizeEmail(email);
      const account = accounts.validEmail(normalized) ? await Account.findOne({email:normalized}).select("+credentialHash +authVersion") : null;
      if (!await checkPassword(password,account?.credentialHash)) return res.status(401).json({ error: "Invalid email or password." });
      return sendSession(res,await accountSession(account));
    }
    // Retain the legacy endpoint for already deployed single-company clients.
    // New email-based clients never send a role; legacy records have no company ID.
    if (legacyConfigured()) {
      if (role === "manager" && safeEqual(password,process.env.WORKSPACE_MANAGER_PASSWORD)) return sendSession(res,{role,version:managerVersion(),name:"Manager"});
      if (role === "employee" && typeof name === "string" && name.length <= 120) {
        const employee = await Employee.findOne({ name: name.trim(), companyId:null }).select("+credentialHash +authVersion");
        if (await checkPassword(password,employee?.credentialHash)) return sendSession(res,{role,employeeId:employee.id,name:employee.name,version:employee.authVersion});
      }
    }
    return res.status(401).json({error:"Invalid email or password."});
  } catch (error) {
    console.error("Login failed:",error.name); return res.status(503).json({error:"Workspace temporarily unavailable. Try again."});
  }
}
async function register(req, res) {
  if (!registrationEnabled()) return res.status(503).json({error:"Company registration is not enabled."});
  const {companyName,name,email,password}=req.body||{};
  const cleanCompany=accounts.cleanText(companyName,120),cleanName=accounts.cleanText(name,120),normalized=accounts.normalizeEmail(email);
  if (!cleanCompany||!cleanName||!accounts.validEmail(normalized)||!validPassword(password)) return res.status(400).json({error:"Enter a company name, your name, a valid email and a password of 12–128 characters."});
  try {
    const { account }=await accounts.createCompany({companyName:cleanCompany,name:cleanName,email:normalized,credentialHash:await hashPassword(password)});
    return sendSession(res,await accountSession(account));
  } catch (err) {
    if (err.code===11000) return res.status(409).json({error:"Unable to register with this email. Try signing in or contact your workspace admin."});
    console.error("Registration failed:",err.name);
    return res.status(503).json({error:"Unable to create your workspace. Please try again."});
  }
}
async function requireAuth(req,res,next) {
  if (!configured()) return res.status(503).json({error:"Workspace login is being configured."});
  try {
    const token=(req.get("Authorization")||"").match(/^Bearer ([\w.-]+)$/)?.[1];
    if (!token||token.length>2048) throw new Error("Missing token");
    const pieces=token.split(".");
    if (pieces.length!==2||!safeEqual(sign(pieces[0]),pieces[1])) throw new Error("Invalid signature");
    const session=JSON.parse(Buffer.from(pieces[0],"base64url").toString("utf8"));
    if (!Number.isFinite(session.exp)||session.exp<=Date.now()) throw new Error("Expired token");
    if (session.accountId) {
      const account=await Account.findById(session.accountId).select("+authVersion");
      if (!account?.authVersion||!safeEqual(account.authVersion,session.version)) throw new Error("Revoked account session");
      req.auth=await accountSession(account);
    } else {
      if (!legacyConfigured()) throw new Error("Legacy sign-in disabled");
      if (session.role==="manager") {
        if (!safeEqual(session.version,managerVersion())) throw new Error("Revoked manager session");
      } else if (session.role==="employee") {
        const employee=await Employee.findOne({_id:session.employeeId,companyId:null}).select("+authVersion");
        if(!employee?.authVersion||!safeEqual(employee.authVersion,session.version)) throw new Error("Revoked employee session");
      } else throw new Error("Unknown role");
      req.auth={...session,companyId:null};
    }
    res.set("Cache-Control","no-store"); next();
  } catch { return res.status(401).json({error:"Please sign in again."}); }
}
const passwordReady=(req,res,next)=>req.auth.mustChangePassword
  ? res.status(403).json({error:"Change your temporary password before accessing your workspace.",code:"PASSWORD_CHANGE_REQUIRED"}) : next();
const managerOnly=(req,res,next)=>req.auth?.role==="manager"?next():res.status(403).json({error:"Manager access required."});
async function changePassword(req,res) {
  const {currentPassword,newPassword}=req.body||{};
  if (!req.auth.accountId) return res.status(400).json({error:"Legacy accounts cannot change their password here."});
  if (!validPassword(currentPassword)||!validPassword(newPassword)||currentPassword===newPassword) return res.status(400).json({error:"Choose a different password of 12–128 characters."});
  try {
    const account=await Account.findById(req.auth.accountId).select("+credentialHash +authVersion");
    if (!account || !await checkPassword(currentPassword,account.credentialHash)) return res.status(400).json({error:"Current password is incorrect."});
    const updated=await Account.findOneAndUpdate({_id:account._id,authVersion:account.authVersion},{$set:{credentialHash:await hashPassword(newPassword),authVersion:accounts.newVersion(),mustChangePassword:false}},{new:true}).select("+authVersion");
    if (!updated) return res.status(409).json({error:"Account changed. Sign in again."});
    return sendSession(res,await accountSession(updated));
  } catch(err) { console.error("Password change failed:",err.name);return res.status(503).json({error:"Unable to change password. Try again."}); }
}
async function logout(req,res) {
  if (req.auth.accountId) {
    try { await Account.updateOne({_id:req.auth.accountId,authVersion:req.auth.version},{$set:{authVersion:accounts.newVersion()}}); }
    catch (err) { return res.status(503).json({error:"Unable to revoke session. Try again."}); }
  }
  return res.json({message:"Signed out."});
}
async function setEmployeeAccess(req,res) {
  const {password}=req.body||{};
  if(!validPassword(password))return res.status(400).json({error:"Choose a temporary password with 12–128 characters."});
  try {
    if(req.auth.accountId) {
      const account=await Account.findOneAndUpdate({companyId:req.auth.companyId,employeeId:req.params.id,role:"employee"},{$set:{credentialHash:await hashPassword(password),authVersion:accounts.newVersion(),mustChangePassword:true}});
      if(!account)return res.status(404).json({error:"Employee not found."});
    } else {
      const employee=await Employee.findOneAndUpdate({_id:req.params.id,companyId:null},{$set:{credentialHash:await hashPassword(password),authVersion:accounts.newVersion()}});
      if(!employee)return res.status(404).json({error:"Employee not found."});
    }
    return res.json({message:"Temporary password set. Share it privately."});
  } catch(error) { return res.status(error.name==="CastError"?400:500).json({error:"Unable to update access."}); }
}
module.exports={configured,legacyConfigured,registrationEnabled,loginLimit,registerLimit,passwordLimit,login,register,requireAuth,passwordReady,managerOnly,changePassword,logout,setEmployeeAccess,hashPassword,checkPassword,validPassword,issueToken,accountSession};
