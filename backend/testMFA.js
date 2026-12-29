const assert = require("node:assert/strict");

const {
    generateSecret,
    createTOTP,
    generateSetupURI,
    verifyOTP
} = require("./src/services/mfaService");

try {

    const email = "test@example.com";

    const secret = generateSecret();

    assert.ok(secret);

    console.log("MFA secret generated successfully");

    const uri = generateSetupURI(email, secret);

    assert.ok(uri.startsWith("otpauth://totp/"));

    console.log("Authenticator URI generated successfully");

    const totp = createTOTP(email, secret);

    const timestamp = Date.now();

    const token = totp.generate({ timestamp });

    assert.equal(token.length, 6);

    console.log("6-digit OTP generated successfully");

    const valid = verifyOTP(
        email,
        secret,
        token,
        timestamp
    );

    assert.notEqual(valid, null);

    console.log("Valid OTP accepted");

    const invalid = verifyOTP(
        email,
        secret,
        "123",
        timestamp
    );

    assert.equal(invalid, null);

    console.log("Invalid OTP format rejected");

    const expired = verifyOTP(
        email,
        secret,
        token,
        timestamp + 120000
    );

    assert.equal(expired, null);

    console.log("Expired OTP rejected");

    console.log("\nAll MFA unit tests passed successfully");

} catch (error) {

    console.error("MFA test failed:", error.message);

    process.exitCode = 1;
}