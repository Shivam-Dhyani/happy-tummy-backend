const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  companyId: { type: mongoose.Schema.Types.ObjectId, ref: "Company", default: null, index: true },
  email: { type: String, lowercase: true, trim: true, maxlength: 254 },
  department: { type: String, trim: true, maxlength: 100 },
  employeeCode: { type: String, trim: true, maxlength: 60 },
  credentialHash: { type: String, select: false },
  authVersion: { type: String, select: false },
  name: { type: String, required: true, maxlength: 120 },
});
schema.index({ companyId: 1, email: 1 }, { unique: true, partialFilterExpression: { email: { $type: "string" } } });
module.exports = mongoose.model("Employee", schema);
