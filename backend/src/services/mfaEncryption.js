const crypto = require("crypto");

const algorithm = "aes-256-gcm";

const getKey = () => {

    const key = process.env.MFA_ENCRYPTION_KEY;

    if (!key || !/^[a-fA-F0-9]{64}$/.test(key)) {
        throw new Error("Invalid MFA encryption key");
    }

    return Buffer.from(key, "hex");
};

// Encrypt MFA secret
const encryptSecret = (secret, tenantId, userId) => {

    const key = getKey();

    const iv = crypto.randomBytes(12);

    const cipher = crypto.createCipheriv(
        algorithm,
        key,
        iv
    );

    const context = Buffer.from(
        JSON.stringify(["mfa", tenantId, String(userId)])
    );

    cipher.setAAD(context);

    const encrypted = Buffer.concat([
        cipher.update(secret, "utf8"),
        cipher.final()
    ]);

    const authTag = cipher.getAuthTag();

    return {
        encryptedData: encrypted.toString("hex"),
        iv: iv.toString("hex"),
        authTag: authTag.toString("hex")
    };
};

// Decrypt MFA secret
const decryptSecret = (data, tenantId, userId) => {

    const key = getKey();

    if (
        !/^[a-f0-9]{24}$/i.test(data.iv) ||
        !/^[a-f0-9]{32}$/i.test(data.authTag) ||
        !/^(?:[a-f0-9]{2})+$/i.test(data.encryptedData)
    ) {
        throw new Error("Invalid encrypted data");
    }

    const decipher = crypto.createDecipheriv(
        algorithm,
        key,
        Buffer.from(data.iv, "hex"),
        { authTagLength: 16 }
    );

    const context = Buffer.from(
        JSON.stringify(["mfa", tenantId, String(userId)])
    );

    decipher.setAAD(context);

    decipher.setAuthTag(
        Buffer.from(data.authTag, "hex")
    );

    const decrypted = Buffer.concat([
        decipher.update(
            Buffer.from(data.encryptedData, "hex")
        ),
        decipher.final()
    ]);

    return decrypted.toString("utf8");
};

module.exports = {
    encryptSecret,
    decryptSecret
};