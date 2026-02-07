const express = require('express');
const router = express.Router();
const authController = require('../controllers/authController');

// Login & OTP
router.post('/login', authController.login);
router.post('/verify-otp', authController.verifyOtp);

// Forgot / Reset password
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password', authController.resetPassword);

// Change password
router.post('/change-password', authController.changePassword);

// Logout
router.post('/logout', authController.logout);

module.exports = router;
