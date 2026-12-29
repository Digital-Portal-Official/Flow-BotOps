const mongoose = require("mongoose");

const credentialSchema = new mongoose.Schema(
    {
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        tenantId: {
            type: String,
            required: true,
            index: true
        },

        portalOrigin: {
            type: String,
            required: true,
            trim: true
        },

        encryptedData: {
            type: String,
            required: true,
            select: false
        },

        encryptedDEK: {
            type: String,
            required: true,
            select: false
        },

        iv: {
            type: String,
            required: true,
            select: false
        },

        authTag: {
            type: String,
            required: true,
            select: false
        },

        keyId: {
            type: String,
            required: true
        },

        encryptionAlgorithm: {
            type: String,
            enum: ["AES-256-GCM"],
            default: "AES-256-GCM",
            required: true
        },

        createdBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        isActive: {
            type: Boolean,
            default: true
        },

        lastUsedAt: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true
    }
);

credentialSchema.index(
    {
        tenantId: 1,
        name: 1
    },
    {
        unique: true
    }
);

module.exports = mongoose.model(
    "Credential",
    credentialSchema
);