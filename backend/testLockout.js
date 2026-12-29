const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const crypto = require("crypto");
const assert = require("node:assert/strict");

dotenv.config({
    path: path.resolve(__dirname, "../.env"),
    quiet: true
});

const connectDB = require("./src/config/database");
const User = require("./src/models/User");
const { hashPassword } = require("./src/services/passwordService");

const testLockout = async () => {

    let testUser;

    try {
        await connectDB();

        const password = crypto.randomBytes(24).toString("hex");

        testUser = await User.create({
            name: "Lockout Test User",
            email: "lockout@example.com",
            tenantId: crypto.randomUUID(),
            passwordHash: await hashPassword(password),
            role: "operator",
            failedAttempts: 4
        });

        console.log("Temporary test user created");
        console.log("Initial failed attempts: 4");

        const login = async (inputPassword) => {

            const response = await fetch(
                "http://127.0.0.1:5000/api/auth/login",
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json",
                        "X-BotOps": "1"
                    },
                    body: JSON.stringify({
                        email: testUser.email,
                        tenantId: testUser.tenantId,
                        password: inputPassword
                    }),
                    signal: AbortSignal.timeout(10000)
                }
            );

            return response.status;
        };

        const failedLogin = await login(crypto.randomUUID());

        assert.equal(failedLogin, 401);

        console.log("Fifth failed attempt rejected");

        const lockedUser = await User.findOne({
            _id: testUser._id,
            tenantId: testUser.tenantId
        });

        assert.ok(lockedUser.lockUntil);

        const remaining = lockedUser.lockUntil.getTime() - Date.now();

        assert.ok(remaining > 840000 && remaining <= 900000);

        console.log("15-minute account lock verified");

        const correctLogin = await login(password);

        assert.equal(correctLogin, 401);

        console.log("Correct password rejected during lockout");

        console.log("Account lockout test passed successfully");

    } catch (error) {

        console.error("Test failed:", error.message);
        process.exitCode = 1;

    } finally {

        if (testUser) {
            await User.deleteOne({
                _id: testUser._id,
                tenantId: testUser.tenantId
            });

            console.log("Temporary test user removed");
        }

        await mongoose.disconnect();
    }
};

testLockout();
