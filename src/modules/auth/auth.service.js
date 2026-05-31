import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import User from "../user/user.model.js";
import { sendEmail } from "../../services/email.service.js";
import { SALT_ROUND } from "../../config/config.service.js";

const RESET_LINK_EXPIRY_MINUTES = 15;
const RESET_ACCESS_EXPIRY_MINUTES = 10;

const httpError = (message, status) => new Error(message, { cause: { status } });

const ensureJwtSecret = () => {
  if (!process.env.JWT_SECRET) {
    throw httpError("JWT_SECRET is not defined", 500);
  }
};

const buildAppUrl = (req) => {
  if (process.env.APP_URL || process.env.FRONTEND_URL) {
    return (process.env.APP_URL || process.env.FRONTEND_URL).replace(/\/+$/, "");
  }

  return `${req.protocol}://${req.get("host")}`;
};

const buildPasswordResetLink = ({ req, email, token }) => {
  const baseUrl = buildAppUrl(req);
  const url = new URL("/auth/reset-password/access", baseUrl);
  url.searchParams.set("email", email);
  url.searchParams.set("token", token);

  return url.toString();
};

// SIGNUP
export const signup = async (req) => {
  const { firstName, lastName, email, password } = req.body;

  if (!email || !password) {
    throw httpError("Email and password are required", 400);
  }

  const existingUser = await User.findOne({ email });

  // generate OTP
  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const hashedOtp = await bcrypt.hash(otp, SALT_ROUND);

  // hash password
  const hashedPassword = await bcrypt.hash(password, SALT_ROUND);

  // verified user
  if (existingUser && existingUser.isVerified) {
    throw httpError("Email already exists", 409);
  }

  // user exists but not verified resend OTP
  if (existingUser && !existingUser.isVerified) {
    existingUser.otp = hashedOtp;

    existingUser.otpExpiresAt = new Date(Date.now() + 5 * 60 * 1000);

    await existingUser.save();
  } else {
    // create new user
    await User.create({
      firstName,
      lastName,
      email,
      password: hashedPassword,
      otp: hashedOtp,
      otpExpiresAt: new Date(Date.now() + 5 * 60 * 1000),
      isVerified: false,
    });
  }

  // send email
  await sendEmail(
    email,
    "Verify your account",
    `Your OTP is ${otp}. It expires in 5 minutes.`
  );

  return { message: "Check your email for OTP" };
};

// VERIFY OTP
export const verifyOtp = async (req) => {
  const { email, otp } = req.body;

  if (!email || !otp) {
    throw httpError("Email and OTP are required", 400);
  }

  const user = await User.findOne({ email });
  if (!user) throw httpError("User not found", 404);

  
  if (!user.otpExpiresAt || user.otpExpiresAt < new Date()) {
    throw httpError("OTP expired", 400);
  }

  const valid = await bcrypt.compare(otp, user.otp);
  if (!valid) throw httpError("Invalid OTP", 400);

  user.isVerified = true;
  user.otp = null;
  user.otpExpiresAt = null;

  await user.save();

  return { message: "Account verified" };
};

// LOGIN
export const login = async (req) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw httpError("Email and password are required", 400);
  }

  const user = await User.findOne({ email });
  if (!user) throw httpError("Invalid credentials", 401);

  // unverified users
  if (!user.isVerified) {
    throw httpError("Please verify your account first", 403);
  }

  const match = await bcrypt.compare(password, user.password);
  if (!match) throw httpError("Invalid credentials", 401);

  ensureJwtSecret();

  const token = jwt.sign(
    { id: user._id, email: user.email },
    process.env.JWT_SECRET,
    { expiresIn: "1d" }
  );

  return { token };
};

export const forgotPassword = async (req) => {
  const { email } = req.body;

  if (!email) {
    throw httpError("Email is required", 400);
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw httpError("User not found", 404);
  }

  const rawToken = crypto.randomBytes(32).toString("hex");
  const hashedToken = crypto.createHash("sha256").update(rawToken).digest("hex");

  user.passwordResetToken = hashedToken;
  user.passwordResetExpiresAt = new Date(
    Date.now() + RESET_LINK_EXPIRY_MINUTES * 60 * 1000
  );
  await user.save();

  const resetLink = buildPasswordResetLink({ req, email: user.email, token: rawToken });

  await sendEmail(
    user.email,
    "Your one-time password reset link",
    `Open this one-time link to continue resetting your password: ${resetLink}`,
    `<p>Use this one-time link to reset your password:</p><p><a href="${resetLink}">${resetLink}</a></p><p>This link expires in ${RESET_LINK_EXPIRY_MINUTES} minutes and can only be used once.</p>`
  );

  return { message: "Check your email for the one-time access link" };
};

export const consumeResetLink = async (req) => {
  ensureJwtSecret();

  const { email, token } = req.query;

  if (!email || !token) {
    throw httpError("Email and token are required", 400);
  }

  const user = await User.findOne({ email });
  if (!user) {
    throw httpError("User not found", 404);
  }

  if (!user.passwordResetToken || !user.passwordResetExpiresAt) {
    throw httpError("Reset link is invalid", 400);
  }

  if (user.passwordResetExpiresAt < new Date()) {
    user.passwordResetToken = null;
    user.passwordResetExpiresAt = null;
    await user.save();
    throw httpError("Reset link expired", 400);
  }

  const hashedToken = crypto.createHash("sha256").update(String(token)).digest("hex");
  if (hashedToken !== user.passwordResetToken) {
    throw httpError("Reset link is invalid", 400);
  }

  user.passwordResetToken = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  const accessToken = jwt.sign(
    { id: user._id, email: user.email, purpose: "password-reset" },
    process.env.JWT_SECRET,
    { expiresIn: `${RESET_ACCESS_EXPIRY_MINUTES}m` }
  );

  return {
    message: "Reset link verified",
    accessToken,
    expiresInMinutes: RESET_ACCESS_EXPIRY_MINUTES,
  };
};

export const resetPassword = async (req) => {
  ensureJwtSecret();

  const { accessToken, newPassword } = req.body;

  if (!accessToken || !newPassword) {
    throw httpError("Access token and new password are required", 400);
  }

  const decoded = jwt.verify(accessToken, process.env.JWT_SECRET);
  if (decoded.purpose !== "password-reset") {
    throw httpError("Invalid reset access token", 400);
  }

  const user = await User.findById(decoded.id);
  if (!user) {
    throw httpError("User not found", 404);
  }

  user.password = await bcrypt.hash(newPassword, SALT_ROUND);
  user.passwordResetToken = null;
  user.passwordResetExpiresAt = null;
  await user.save();

  return { message: "Password reset successfully" };
};
