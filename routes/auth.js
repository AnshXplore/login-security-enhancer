// routes/auth.js
const express = require("express");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const LoginAttempt = require("../models/LoginAttempt");
const loginLimiter = require("../middleware/loginLimiter");

const router = express.Router();

const MAX_LOGIN_ATTEMPTS =
  parseInt(process.env.MAX_LOGIN_ATTEMPTS, 10) || 5;
const LOCK_TIME_MINUTES =
  parseInt(process.env.LOCK_TIME_MINUTES, 10) || 15;

// Helper: create JWT
function createToken(user) {
  return jwt.sign(
    { id: user._id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1h" }
  );
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    const existing = await User.findOne({ email: email.toLowerCase().trim() });
    if (existing)
      return res.status(409).json({ message: "User already exists" });

    const saltRounds = 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    const user = await User.create({
      email: email.toLowerCase().trim(),
      passwordHash,
    });

    return res.status(201).json({
      message: "User registered successfully",
      userId: user._id,
    });
  } catch (err) {
    console.error("Register error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

// POST /api/auth/login
router.post("/login", loginLimiter, async (req, res) => {
  const { email, password } = req.body;
  const ip = req.ip;

  try {
    if (!email || !password)
      return res.status(400).json({ message: "Email and password are required" });

    const user = await User.findOne({ email: email.toLowerCase().trim() });

    // If user not found, still log attempt
    if (!user) {
      await LoginAttempt.create({
        email,
        ip,
        success: false,
      });
      return res.status(401).json({ message: "Invalid credentials" });
    }

    // Check if account is locked again (safety)
    if (user.lockUntil && user.lockUntil > Date.now()) {
      const remainingMs = user.lockUntil - Date.now();
      const remainingMinutes = Math.ceil(remainingMs / 60000);
      return res.status(429).json({
        message: `Account locked. Try again in ${remainingMinutes} minute(s).`,
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);

    if (!isMatch) {
      user.failedLoginAttempts += 1;

      // If threshold reached → lock account
      if (user.failedLoginAttempts >= MAX_LOGIN_ATTEMPTS) {
        user.lockUntil = new Date(
          Date.now() + LOCK_TIME_MINUTES * 60 * 1000
        );
      }

      await user.save();

      await LoginAttempt.create({
        user: user._id,
        email: user.email,
        ip,
        success: false,
      });

      return res.status(401).json({ message: "Invalid credentials" });
    }

    // If success → reset attempts and lock
    user.failedLoginAttempts = 0;
    user.lockUntil = undefined;
    await user.save();

    await LoginAttempt.create({
      user: user._id,
      email: user.email,
      ip,
      success: true,
    });

    const token = createToken(user);

    return res.json({
      message: "Login successful",
      token,
    });
  } catch (err) {
    console.error("Login error:", err);
    return res.status(500).json({ message: "Internal server error" });
  }
});

module.exports = router;
