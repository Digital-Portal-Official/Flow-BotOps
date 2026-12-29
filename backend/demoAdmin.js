const mongoose = require("mongoose");
const dotenv = require("dotenv");
const path = require("path");
const fs = require("fs");

dotenv.config({
    path: path.resolve(__dirname, "../.env"),
    quiet: true
});

const connectDB = require("./src/config/database");
const User = require("./src/models/User");
const { hashPassword } = require("./src/services/passwordService");

const createAdmin = async () => {
    try {
        if (
            process.env.NODE_ENV !== "development" ||
            process.env.BOTOPS_DEMO !== "1"
        ) {
            throw new Error("Demo mode is disabled");
        }

        const password = fs.readFileSync(0, "utf8").trim();

        if (password.length < 8) {
            throw new Error("Password is too short");
        }

        await connectDB();

        const existingAdmin = await User.findOne({
            email: "admin@gmail.com",
            tenantId: "demo"
        });

        if (existingAdmin) {
            console.log("Admin account already exists");
            return;
        }

        const hashedPassword = await hashPassword(password);

        await User.create({
            name: "Flow BotOps Admin",
            email: "admin@gmail.com",
            passwordHash: hashedPassword,
            tenantId: "demo",
            role: "admin",
            isActive: true,
            mfaEnabled: false
        });

        console.log("Admin created successfully");
        console.log("Email: admin@gmail.com");
        console.log("Role: Admin");

    } catch (error) {
        console.error("Error:", error.message);
        process.exitCode = 1;

    } finally {
        await mongoose.disconnect();
    }
};

createAdmin();