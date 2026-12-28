const mongoose = require("mongoose");
const schema = new mongoose.Schema({
  name: { type: String, required: true, trim: true, maxlength: 120 },
  adminAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "Account", required: true, unique: true },
}, { timestamps: true });
module.exports = mongoose.model("Company", schema);
