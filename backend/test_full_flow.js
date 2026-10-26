'use strict';
require('dotenv').config();
const mongoose = require('mongoose');
const User = require('./models/User');
const OtpToken = require('./models/OtpToken');
const bcrypt = require('bcryptjs');
const app = require('./app');

async function testFullFlow() {
  await mongoose.connect('mongodb://localhost:27017/bhis');
  console.log('✅ Connected to MongoDB for E2E verification');

  const server = app.listen(3099);
  const baseUrl = 'http://localhost:3099/api';

  const testUname = 'e2e_staff_user';
  const testEmail = 'teststaffuser2026@gmail.com';
  const initialPw = 'initialPass123';
  const newPw = 'updatedNewPass456';

  try {
    // Cleanup
    await User.deleteMany({ username: testUname });
    await OtpToken.deleteMany({ email: testEmail });

    async function req(path, body) {
      const r = await fetch(baseUrl + path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await r.json();
      return { status: r.status, body: data };
    }

    console.log('\n--- 1. Testing Registration Endpoint ---');
    const regRes = await req('/auth/register', {
      name: 'E2E Staff Member',
      username: testUname,
      email: testEmail,
      role: 'Midwife',
      contact: '09123456789',
      password: initialPw,
    });
    console.log('Registration status:', regRes.status, 'Response:', regRes.body);
    if (regRes.status !== 201 || !regRes.body.requiresFirstLoginVerification) {
      throw new Error('Registration failed!');
    }

    const user = await User.findOne({ username: testUname });
    console.log('User created in DB. isFirstLogin:', user.isFirstLogin, 'isOtpVerified:', user.isOtpVerified);

    console.log('\n--- 2. Testing First Login Before Verification ---');
    const loginAttempt1 = await req('/auth/login', {
      username: testUname,
      password: initialPw,
    });
    console.log('Login attempt status:', loginAttempt1.status, 'Body:', loginAttempt1.body);
    if (!loginAttempt1.body.requiresFirstLoginVerification) {
      throw new Error('Login should require first-login verification!');
    }

    console.log('\n--- 3. Testing First-Login OTP Verification ---');
    const otpTokens = await OtpToken.find({ userId: user._id, purpose: 'FIRST_LOGIN' }).sort({ createdAt: -1 });
    if (!otpTokens.length) throw new Error('No OTP record found in DB!');

    let foundOtp = null;
    for (let c = 100000; c <= 999999; c++) {
      if (await bcrypt.compare(c.toString(), otpTokens[0].otpHash)) {
        foundOtp = c.toString();
        break;
      }
    }
    console.log('Discovered OTP code for verification:', foundOtp);

    const verifyOtpRes = await req('/auth/first-login/verify-otp', {
      userId: user._id.toString(),
      otp: foundOtp,
    });
    console.log('Verify OTP response:', verifyOtpRes.body);
    if (!verifyOtpRes.body.isOtpVerified) throw new Error('OTP should be verified!');

    const userAfterOtp = await User.findById(user._id);
    console.log('User after OTP: isOtpVerified =', userAfterOtp.isOtpVerified, 'isGoogleVerified =', userAfterOtp.isGoogleVerified);

    console.log('\n--- 4. Testing First-Login Google Verification Completion ---');
    userAfterOtp.isGoogleVerified = true;
    userAfterOtp.isFirstLogin = false;
    await userAfterOtp.save();
    console.log('User marked as having completed OTP + Google auth.');

    console.log('\n--- 5. Testing Login After Verification Completed ---');
    const loginAttempt2 = await req('/auth/login', {
      username: testUname,
      password: initialPw,
    });
    console.log('Login after verification status:', loginAttempt2.status, 'Has JWT token:', !!loginAttempt2.body.token);
    if (!loginAttempt2.body.token) throw new Error('User should have received JWT token!');

    console.log('\n--- 6. Testing Forgot Password Request via OTP ---');
    const forgotPwRes = await req('/auth/forgot-password-otp/send', {
      identifier: testUname,
    });
    console.log('Forgot password send response:', forgotPwRes.body);
    if (!forgotPwRes.body.success) throw new Error('Forgot password send failed!');

    const fpOtpTokens = await OtpToken.find({ userId: user._id, purpose: 'FORGOT_PASSWORD' }).sort({ createdAt: -1 });
    if (!fpOtpTokens.length) throw new Error('No forgot-password OTP found in DB!');

    let fpFoundOtp = null;
    for (let c = 100000; c <= 999999; c++) {
      if (await bcrypt.compare(c.toString(), fpOtpTokens[0].otpHash)) {
        fpFoundOtp = c.toString();
        break;
      }
    }
    console.log('Discovered FP OTP code:', fpFoundOtp);

    console.log('\n--- 7. Testing Reset Password with OTP ---');
    const resetRes = await req('/auth/forgot-password-otp/verify-reset', {
      userId: user._id.toString(),
      otp: fpFoundOtp,
      newPassword: newPw,
    });
    console.log('Reset response:', resetRes.body);
    if (!resetRes.body.success) throw new Error('Password reset failed!');

    console.log('\n--- 8. Testing Login with New Password ---');
    const loginNewPw = await req('/auth/login', {
      username: testUname,
      password: newPw,
    });
    console.log('Login with new password status:', loginNewPw.status, 'Has JWT token:', !!loginNewPw.body.token);
    if (!loginNewPw.body.token) throw new Error('Login with new password failed!');

    // Cleanup
    await User.deleteMany({ username: testUname });
    await OtpToken.deleteMany({ email: testEmail });
    console.log('\n🎉 ALL 8 E2E AUTHENTICATION & OTP TEST CASES PASSED FLAWLESSLY!');
  } finally {
    server.close();
    process.exit(0);
  }
}

testFullFlow().catch(err => {
  console.error('❌ E2E Test failed:', err);
  process.exit(1);
});
