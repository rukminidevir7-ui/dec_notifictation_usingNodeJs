const bcrypt = require('bcryptjs');
const userModel = require('../models/userModel');
const { sendOTP } = require('../services/emailService');

const MAX_ATTEMPTS = 3;
const LOCK_MINUTES = 10;
const OTP_EXPIRY_MIN = 5;

/* =========================
   LOGIN
========================= */
const login = async (req, res) => {
  const { email, password } = req.body;

  const user = await userModel.findByEmail(email);
  if (!user) {
    return res.json({ success: false, message: 'Invalid credentials' });
  }

  // Check account lock
  if (user.account_locked && user.lock_until > new Date()) {
    return res.json({
      success: false,
      message: 'Account locked. OTP required.',
      attemptsLeft: 0,
      accountLocked: true,
      otpRequired: true
    });
  }

  const isMatch = await bcrypt.compare(password, user.password);

  if (!isMatch) {
    const attempts = user.failed_attempts + 1;

    // LOCK ACCOUNT
    if (attempts >= MAX_ATTEMPTS) {
      const otp = Math.floor(100000 + Math.random() * 900000).toString();
      const lockUntil = new Date(Date.now() + LOCK_MINUTES * 60000);
      const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MIN * 60000);

      await userModel.updateLoginFailure(
        user.id,
        attempts,
        true,
        lockUntil,
        otp,
        otpExpiry
      );

      await sendOTP(user.email, otp);

      return res.json({
        success: false,
        message: 'Account locked for 10 minutes. OTP sent.',
        attemptsLeft: 0,
        accountLocked: true,
        otpRequired: true
      });
    }

    // NORMAL FAILED ATTEMPT
    await userModel.updateLoginFailure(
      user.id,
      attempts,
      false,
      null,
      null,
      null
    );

    return res.json({
      success: false,
      message: `Invalid credentials. Attempts left: ${MAX_ATTEMPTS - attempts}`,
      attemptsLeft: MAX_ATTEMPTS - attempts,
      accountLocked: false,
      otpRequired: false
    });
  }

  // SUCCESS LOGIN
  await userModel.resetLoginState(user.id);

  return res.json({
    success: true,
    message: 'Login successful',
    attemptsLeft: MAX_ATTEMPTS,
    accountLocked: false,
    otpRequired: false,
    role: user.role
  });
};

/* =========================
   VERIFY OTP (ACCOUNT UNLOCK)
========================= */
const verifyOtp = async (req, res) => {
  const { email, otp } = req.body;
  const user = await userModel.findByEmail(email);

  if (!user || user.otp !== otp || user.otp_expiry < new Date()) {
    return res.json({ success: false, message: 'Invalid or expired OTP' });
  }

  await userModel.resetLoginState(user.id);

  return res.json({
    success: true,
    message: 'Account unlocked successfully. Please login now.',
    attemptsLeft: 3,
    accountLocked: false,
    otpRequired: false
  });
};

/* =========================
   FORGOT PASSWORD (SEND OTP)
========================= */
const forgotPassword = async (req, res) => {
  const { email } = req.body;
  const user = await userModel.findByEmail(email);

  if (!user) {
    return res.json({ success: false, message: 'User not found' });
  }

  // Check forgot attempts
  const attemptsData = await userModel.getForgotAttempts(email);
  const today = new Date().toDateString();
  let attempts = attemptsData.forgot_attempts || 0;
  let lastDate = attemptsData.forgot_date ? new Date(attemptsData.forgot_date).toDateString() : null;

  if (lastDate !== today) {
    attempts = 0;
  }

  if (attempts >= 2) {
    await userModel.blockAccount(user.id);
    return res.json({ success: false, message: 'Account blocked due to too many forgot password attempts. Please contact admin.' });
  }

  attempts += 1;
  await userModel.updateForgotAttempts(user.id, attempts, new Date());

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  const otpExpiry = new Date(Date.now() + OTP_EXPIRY_MIN * 60000);

  await userModel.updateLoginFailure(
    user.id,
    user.failed_attempts,
    user.account_locked,
    user.lock_until,
    otp,
    otpExpiry
  );

  await sendOTP(email, otp);

  return res.json({
    success: true,
    message: 'OTP sent to registered email'
  });
};

/* =========================
   RESET PASSWORD (OTP BASED)
========================= */
const resetPassword = async (req, res) => {
  const { email, otp, newPassword, confirmPassword } = req.body;
  const user = await userModel.findByEmail(email);

  if (!user) {
    return res.json({ success: false, message: 'User not found' });
  }

  if (newPassword !== confirmPassword) {
    return res.json({ success: false, message: 'Passwords do not match' });
  }

  if (user.otp !== otp || user.otp_expiry < new Date()) {
    const attemptsData = await userModel.getResetAttempts(email);
    let attempts = attemptsData.reset_attempts || 0;
    attempts += 1;

    if (attempts >= 3) {
      await userModel.blockAccount(user.id);
      await userModel.resetResetAttempts(user.id); // reset after blocking?
      return res.json({ success: false, message: 'Account blocked due to too many invalid OTP attempts. Please contact admin.' });
    }

    await userModel.updateResetAttempts(user.id, attempts);
    return res.json({ success: false, message: `Invalid or expired OTP. Attempts left: ${3 - attempts}` });
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);

  await userModel.updatePassword(user.id, hashedPassword);
  await userModel.resetLoginState(user.id);
  await userModel.resetResetAttempts(user.id);

  return res.json({
    success: true,
    message: 'Password reset successful. Please login.'
  });
};

/* =========================
   CHANGE PASSWORD (OLD → NEW)
========================= */
const changePassword = async (req, res) => {
  const { email, oldPassword, newPassword, confirmPassword } = req.body;
  const user = await userModel.findByEmail(email);

  if (!user) {
    return res.json({ success: false, message: 'User not found' });
  }

  const isOldValid = await bcrypt.compare(oldPassword, user.password);
  if (!isOldValid) {
    return res.json({ success: false, message: 'Old password is incorrect' });
  }

  if (newPassword !== confirmPassword) {
    return res.json({ success: false, message: 'Passwords do not match' });
  }

  const hashedPassword = await bcrypt.hash(newPassword, 10);
  await userModel.updatePassword(user.id, hashedPassword);

  return res.json({
    success: true,
    message: 'Password changed successfully'
  });
};

/* =========================
   LOGOUT
========================= */
const logout = async (req, res) => {
  const { email } = req.body;
  const user = await userModel.findByEmail(email);

  if (!user) {
    return res.json({ success: false, message: 'User not found' });
  }

  await userModel.updateIsActive(user.id, false);

  return res.json({
    success: true,
    message: 'Logout successful',
    isActive: false
  });
};

module.exports = {
  login,
  verifyOtp,
  forgotPassword,
  resetPassword,
  changePassword,
  logout
};
