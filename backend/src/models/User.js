const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true
        },

        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true
        },

        passwordHash: {
            type: String,
            required: true,
            select: false
        },

        tenantId: {
            type: String,
            required: true
        },

        role: {
            type: String,
            enum: ["admin", "reviewer", "operator", "viewer"],
            default: "operator"
        },

        failedAttempts: {
            type: Number,
            default: 0
        },

        lockUntil: {
            type: Date,
            default: null
        },

        authVersion: { type: Number, default: 0 },
        mfaEnabled: {
            type: Boolean,
            default: false
        },

        mfaSecret: {
            type: new mongoose.Schema({
                encryptedData: String,
                iv: String,
                authTag: String
            }, {
                _id: false
            }),
            default: null,
            select: false
        },

        mfaLastCounter: {
            type: Number,
            default: -1,
            select: false
        },

        mfaVerifiedAt: {
            type: Date,
            default: null
        },

        isActive: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true
    }
);

userSchema.index(
    { tenantId: 1, email: 1 },
    { unique: true }
);

module.exports = mongoose.model("User", userSchema);
