require("dotenv").config({
    path: "../.env",
    quiet: true
});

const mongoose = require("mongoose");
const crypto = require("crypto");
const assert = require("node:assert/strict");

const connectDB = require("./src/config/database");
const connectRedis = require("./src/config/redis");
const User = require("./src/models/User");

const {
    generateSecret,
    createTOTP
} = require("./src/services/mfaService");

const {
    encryptSecret
} = require("./src/services/mfaEncryption");

const {
    verifyUserMFA
} = require("./src/services/mfaVerification");

const {
    hashPassword
} = require("./src/services/passwordService");

const runTest = async () => {

    let redis;
    let user;
    let rateKey;

    try {

        await connectDB();

        redis = await connectRedis();

        const secret = generateSecret();
        const tenantId = crypto.randomUUID();

        user = new User({
            name: "MFA Test User",
            email: "mfatest@example.com",
            tenantId,
            role: "operator",
            passwordHash: await hashPassword(
                crypto.randomBytes(32).toString("hex")
            ),
            mfaEnabled: true
        });

        user.mfaSecret = encryptSecret(
            secret,
            tenantId,
            user._id
        );

        await user.save();

        console.log("Temporary MFA user created");

        rateKey = `mfa:attempts:${tenantId}:${user._id}`;

        const totp = createTOTP(user.email, secret);

        const otp = totp.generate();

        // Valid OTP test
        const valid = await verifyUserMFA(
            user._id,
            tenantId,
            otp,
            redis
        );

        assert.equal(valid.success, true);

        console.log("Valid OTP accepted");

        // Replay protection test
        const replay = await verifyUserMFA(
            user._id,
            tenantId,
            otp,
            redis
        );

        assert.equal(replay.success, false);

        assert.equal(
            replay.message,
            "OTP already used or invalid"
        );

        console.log("Reused OTP rejected");

        // Prepare rate limit boundary
        await redis.set(rateKey, "5", "EX", 300);

        const limited = await verifyUserMFA(
            user._id,
            tenantId,
            otp,
            redis
        );

        assert.equal(limited.limited, true);

        console.log("Rate limiting verified");

        const ttl = await redis.ttl(rateKey);

        assert.ok(ttl > 0 && ttl <= 300);

        console.log("Rate limit expiry verified");

        console.log("\nAll MFA security tests passed");

    } catch (error) {

        console.error("Test failed:", error.message);
        process.exitCode = 1;

    } finally {

        if (redis && rateKey) {
            await redis.del(rateKey);
        }

        if (user) {
            await User.deleteOne({
                _id: user._id,
                tenantId: user.tenantId
            });
        }

        if (redis) {
            await redis.quit();
        }

        await mongoose.disconnect();

        console.log("Test data cleaned successfully");
    }
};

runTest();