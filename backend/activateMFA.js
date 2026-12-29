require("dotenv").config({
    path: "../.env",
    quiet: true
});

const mongoose = require("mongoose");
const User = require("./src/models/User");
const connectDB = require("./src/config/database");

const { decryptSecret } = require("./src/services/mfaEncryption");
const { verifyOTP } = require("./src/services/mfaService");

const activateMFA = async () => {

    try {

        if (
            process.env.NODE_ENV !== "development" ||
            process.env.BOTOPS_DEMO !== "1"
        ) {
            throw new Error("Demo mode required");
        }

        const { default: password } =
            await import("@inquirer/password");

        await connectDB();

        const user = await User.findOne({
            email: "admin@gmail.com",
            tenantId: "demo",
            role: "admin",
            isActive: true
        }).select("+mfaSecret +mfaLastCounter");

        if (!user || !user.mfaSecret) {
            throw new Error("MFA setup not found");
        }

        if (user.mfaEnabled) {
            console.log("MFA already enabled");
            return;
        }

        const adminPassword = await password({
            message: "Enter admin password:"
        });

        const response = await fetch(
            "http://127.0.0.1:5000/api/auth/login",
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "X-BotOps": "1"
                },
                body: JSON.stringify({
                    email: user.email,
                    password: adminPassword,
                    tenantId: "demo"
                })
            }
        );

        const data = await response.json();

        if (!response.ok) {
            throw new Error("Admin authentication failed");
        }

        const cookies = response.headers.getSetCookie()
            .map(c => c.split(";")[0])
            .join("; ");

        const logout = await fetch(
            "http://127.0.0.1:5000/api/auth/logout",
            {
                method: "POST",
                headers: {
                    "X-BotOps": "1",
                    "Cookie": cookies
                }
            }
        );

        if (!logout.ok || data.user?.mfaEnabled !== false ||
            data.user?.id !== String(user._id)) {
            throw new Error("Check Step 19 backend update");
        }

        const otp = await password({
            message: "Enter fresh Google Authenticator OTP:"
        });

        const secret = decryptSecret(
            user.mfaSecret,
            user.tenantId,
            user._id
        );

        const counter = verifyOTP(
            user.email,
            secret,
            otp
        );

        if (counter === null || counter <= user.mfaLastCounter) {
            throw new Error("Invalid or previously used OTP");
        }

        const updated = await User.updateOne(
            {
                _id: user._id,
                tenantId: "demo",
                isActive: true,
                mfaEnabled: false,
                "mfaSecret.encryptedData": user.mfaSecret.encryptedData,
                mfaLastCounter: { $lt: counter }
            },
            {
                $set: {
                    mfaEnabled: true,
                    mfaVerifiedAt: new Date(),
                    mfaLastCounter: counter
                }
            }
        );

        if (updated.modifiedCount !== 1) {
            throw new Error("MFA activation failed");
        }

        console.log("OTP verified successfully");
        console.log("MFA activated successfully");
        console.log("Admin account now requires MFA");

    } catch (error) {

        console.error("Error:", error.message);
        process.exitCode = 1;

    } finally {

        await mongoose.disconnect();
    }
};

activateMFA();