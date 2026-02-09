const db = require('../db/db');

const findByEmail = async (email) => {
  const result = await db.query(
    'SELECT * FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0];
};

const updateLoginFailure = async (id, attempts, locked, lockUntil, otp, otpExpiry) => {
  await db.query(
    `UPDATE users 
     SET failed_attempts=$1, account_locked=$2, lock_until=$3, otp=$4, otp_expiry=$5
     WHERE id=$6`,
    [attempts, locked, lockUntil, otp, otpExpiry, id]
  );
};

const resetLoginState = async (id) => {
  await db.query(
    `UPDATE users 
     SET failed_attempts=0, account_locked=false, otp=NULL, otp_expiry=NULL, lock_until=NULL
     WHERE id=$1`,
    [id]
  );
};

const updatePassword = async (id, password) => {
  await db.query(
    'UPDATE users SET password=$1 WHERE id=$2',
    [password, id]
  );
};

const getForgotAttempts = async (email) => {
  const result = await db.query(
    'SELECT forgot_attempts, forgot_date FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0] || { forgot_attempts: 0, forgot_date: null };
};

const updateForgotAttempts = async (id, attempts, date) => {
  await db.query(
    'UPDATE users SET forgot_attempts=$1, forgot_date=$2 WHERE id=$3',
    [attempts, date, id]
  );
};

const blockAccount = async (id) => {
  await db.query(
    'UPDATE users SET account_locked=true WHERE id=$1',
    [id]
  );
};

const getResetAttempts = async (email) => {
  const result = await db.query(
    'SELECT reset_attempts FROM users WHERE email = $1',
    [email]
  );
  return result.rows[0] || { reset_attempts: 0 };
};

const updateResetAttempts = async (id, attempts) => {
  await db.query(
    'UPDATE users SET reset_attempts=$1 WHERE id=$2',
    [attempts, id]
  );
};

const resetResetAttempts = async (id) => {
  await db.query(
    'UPDATE users SET reset_attempts=0 WHERE id=$1',
    [id]
  );
};

const updateIsActive = async (id, isActive) => {
  await db.query(
    'UPDATE users SET is_active=$1 WHERE id=$2',
    [isActive, id]
  );
};

const findById = async (id) => {
  const result = await db.query(
    'SELECT * FROM users WHERE id = $1',
    [id]
  );
  return result.rows[0];
};

module.exports = {
  findByEmail,
  findById,
  updateLoginFailure,
  resetLoginState,
  updatePassword,
  getForgotAttempts,
  updateForgotAttempts,
  blockAccount,
  getResetAttempts,
  updateResetAttempts,
  resetResetAttempts,
  updateIsActive
};
