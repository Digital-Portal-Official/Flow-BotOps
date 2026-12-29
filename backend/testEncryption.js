require("dotenv").config({
    path: "../.env",
    quiet: true
});

const assert = require("node:assert/strict");

const {
    encryptSecret,
    decryptSecret
} = require("./src/services/mfaEncryption");

const {
    generateSecret
} = require("./src/services/mfaService");

try {

    const secret = generateSecret();

    const tenantId = "test-tenant";
    const userId = "test-user";

    const encrypted = encryptSecret(
        secret,
        tenantId,
        userId
    );

    assert.ok(encrypted.encryptedData);

    console.log("MFA secret encrypted successfully");

    assert.notEqual(
        encrypted.encryptedData,
        secret
    );

    console.log("Plaintext protection verified");

    const decrypted = decryptSecret(
        encrypted,
        tenantId,
        userId
    );

    assert.ok(decrypted === secret);

    console.log("Decryption verified successfully");

    const second = encryptSecret(
        secret,
        tenantId,
        userId
    );

    assert.notEqual(encrypted.iv, second.iv);

    console.log("Random IV generation verified");

    const modified = {
        ...encrypted,
        encryptedData:
            (encrypted.encryptedData[0] === "0" ? "1" : "0") +
            encrypted.encryptedData.slice(1)
    };

    assert.throws(() => {
        decryptSecret(modified, tenantId, userId);
    });

    console.log("Tampered data rejected");

    assert.throws(() => {
        decryptSecret(encrypted, "other-tenant", userId);
    });

    console.log("Cross-tenant decryption rejected");

    console.log("\nAll encryption tests passed successfully");

} catch (error) {

    console.error("Test failed:", error.message);

    process.exitCode = 1;
}