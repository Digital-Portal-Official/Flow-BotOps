const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const crypto = require("crypto");

dotenv.config({
    path: path.resolve(__dirname, "../.env"),
    quiet: true
});

const connectDB = require("./src/config/database");
const User = require("./src/models/User");
const { hashPassword } = require("./src/services/passwordService");

const testLogin = async () => {
    let testUser;

    try {
        await connectDB();

        const password = crypto.randomBytes(24).toString("hex");
        const tenantId = crypto.randomUUID();

        testUser = await User.create({
            name: "Test Operator",
            email: "operator@example.com",
            passwordHash: await hashPassword(password),
            tenantId,
            role: "operator"
        });

        console.log("Test user created successfully");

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
                        tenantId,
                        email: testUser.email,
                        password: inputPassword
                    }),
                    signal: AbortSignal.timeout(10000)
                }
            );

            const data = await response.json();

            console.log("Status:", response.status);
            console.log("Message:", data.message);

            return response.status;
        };

        console.log("\nTesting correct password");

        const valid = await login(password);

        console.log("\nTesting incorrect password");

        const invalid = await login(crypto.randomUUID());

        if (valid === 200 && invalid === 401) {
            console.log("\nLogin tests passed successfully");
        } else {
            console.log("\nLogin tests failed");
            process.exitCode = 1;
        }

    } catch (error) {
        console.error("\nTest failed:", error.message);
        console.error("Error name:", error.name);
        console.error("Cause:", error.cause?.code);
        console.error("Stack:", error.stack);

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

testLogin();
