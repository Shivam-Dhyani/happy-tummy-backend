const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  email: { type: String, required: true, trim: true, lowercase: true, unique: true, maxlength: 254 },
  name: { type: String, required: true, trim: true, maxlength: 120 },
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", required: true, index: true },
  role: { type: String, required: true, enum: ["manager", "employee"] },
  employeeId: { type: mongoose.Schema.Types.ObjectId, ref: "Employee" },
  credentialHash: { type: String, required: true, select: false },
  authVersion: { type: String, required: true, select: false },
  mustChangePassword: { type: Boolean, default: false },
  inviteHash: { type: String, select: false },
  inviteExpiresAt: { type: Date },
}, { timestamps: true });
schema.index({ employeeId: 1 }, { unique: true, partialFilterExpression: { employeeId: { $type: "objectId" } } });
schema.index({ inviteHash: 1 }, { unique: true, partialFilterExpression: { inviteHash: { $type: "string" } } });
module.exports = mongoose.model("Account", schema);
