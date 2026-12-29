const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const qrcode = require("qrcode-terminal");

dotenv.config({
    path: path.resolve(__dirname, "../.env"),
    quiet: true
});

const connectDB = require("./src/config/database");
const User = require("./src/models/User");

const {
    generateSecret,
    generateSetupURI,
    verifyOTP
} = require("./src/services/mfaService");

const {
    encryptSecret
} = require("./src/services/mfaEncryption");

const setupMFA = async () => {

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
        }).select("+mfaSecret");

        if (!user) {
            throw new Error("Admin account not found");
        }

        if (user.mfaEnabled || user.mfaSecret) {
            throw new Error("MFA is already configured");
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
                    tenantId: user.tenantId,
                    password: adminPassword
                }),
                signal: AbortSignal.timeout(10000)
            }
        );

        if (!response.ok) {
            throw new Error("Admin authentication failed");
        }

        const cookies = response.headers.getSetCookie()
            .map(cookie => cookie.split(";")[0])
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

        if (!logout.ok) {
            throw new Error("Session cleanup failed");
        }

        const secret = generateSecret();

        const uri = generateSetupURI(
            user.email,
            secret
        );

        console.log("\nScan QR code using Google Authenticator\n");

        qrcode.generate(uri, {
            small: true
        });

        const otp = await password({
            message: "Enter 6-digit OTP:"
        });

        const counter = verifyOTP(
            user.email,
            secret,
            otp
        );

        if (counter === null) {
            throw new Error("Invalid OTP");
        }

        const encryptedSecret = encryptSecret(
            secret,
            user.tenantId,
            user._id
        );

        const result = await User.updateOne(
            {
                _id: user._id,
                tenantId: user.tenantId,
                isActive: true,
                mfaEnabled: false,
                mfaSecret: null
            },
            {
                $set: {
                    mfaSecret: encryptedSecret,
                    mfaLastCounter: counter,
                    mfaVerifiedAt: new Date()
                }
            }
        );

        if (result.modifiedCount !== 1) {
            throw new Error("MFA setup could not be saved");
        }

        console.log("OTP verified successfully");
        console.log("Encrypted MFA secret saved");
        console.log("Google Authenticator linked successfully");
        console.log("MFA login activation pending");

    } catch (error) {

        console.error("Setup failed:", error.message);
        process.exitCode = 1;

    } finally {

        await mongoose.disconnect();
    }
};

setupMFA();