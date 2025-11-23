// models/LoginAttempt.js
const mongoose = require("mongoose");

const loginAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: false, // might fail before we find user
    },
    email: {
      type: String,
    },
    ip: {
      type: String,
    },
    success: {
      type: Boolean,
      required: true,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("LoginAttempt", loginAttemptSchema);
