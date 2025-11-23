// middleware/loginLimiter.js
const User = require("../models/User");

const loginLimiter = async (req, res, next) => {
  try {
    const { email } = req.body;

    // If no email provided, just continue
    if (!email) return next();

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    if (user && user.lockUntil && user.lockUntil > Date.now()) {
      const remainingMs = user.lockUntil - Date.now();
      const remainingMinutes = Math.ceil(remainingMs / 60000);

      return res.status(429).json({
        message: `Account temporarily locked due to too many failed attempts. Try again in ${remainingMinutes} minute(s).`,
      });
    }

    next();
  } catch (err) {
    console.error("loginLimiter error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
};

module.exports = loginLimiter;
