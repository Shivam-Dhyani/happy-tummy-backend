const mongoose = require("mongoose");
const crypto = require("node:crypto");
const Account = require("../models/Account");
const Company = require("../models/Company");
const Employee = require("../models/Employee");
const isEmail = value => /^[a-zA-Z0-9.!#$%&'+\-\/=?^_`{|}~]+@[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?\.[a-zA-Z]{2,}$/.test(value);
const normalizeEmail = value => typeof value === "string" ? value.trim().toLowerCase() : "";
const validEmail = value => value.length <= 254 && isEmail(value);
const cleanText = (value, max) => typeof value === "string" && value.trim().length <= max ? value.trim() : "";
const newVersion = () => crypto.randomBytes(24).toString("hex");
async function inTransaction(fn) {
  const session = await mongoose.startSession();
  try { return await session.withTransaction(() => fn(session)); }
  finally { await session.endSession(); }
}
async function createCompany({ companyName, name, email, credentialHash }) {
  // The unique email constraint and transaction prevent racing registrations
  // from creating an account in someone else's workspace.
  return inTransaction(async session => {
    const accountId = new mongoose.Types.ObjectId();
    const companyId = new mongoose.Types.ObjectId();
    const [company] = await Company.create([{ _id: companyId, name: companyName, adminAccountId: accountId }], { session });
    const [account] = await Account.create([{ _id: accountId, companyId, name, email, role: "manager", credentialHash, authVersion: newVersion(), mustChangePassword: false }], { session });
    return { company, account };
  });
}
async function createEmployee({ companyId, name, email, department, employeeCode, credentialHash, invitation }) {
  if (!companyId) throw new Error("Company is required");
  return inTransaction(async session => {
    const [employee] = await Employee.create([{ companyId, name, email, department, employeeCode }], { session });
    await Account.create([{ companyId, employeeId: employee._id, name, email, role: "employee", credentialHash, authVersion: newVersion(), mustChangePassword: true, ...invitation }], { session });
    return employee;
  });
}
module.exports = { normalizeEmail, validEmail, cleanText, newVersion, createCompany, createEmployee };
