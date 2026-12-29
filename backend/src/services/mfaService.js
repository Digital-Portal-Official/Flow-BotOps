const OTPAuth = require("otpauth");

// Generate random MFA secret
const generateSecret = () => {
    return new OTPAuth.Secret({
        size: 20
    }).base32;
};

// Configure authenticator
const createTOTP = (email, secret) => {

    return new OTPAuth.TOTP({
        issuer: "Flow BotOps",
        label: email,
        algorithm: "SHA1",
        digits: 6,
        period: 30,
        secret: OTPAuth.Secret.fromBase32(secret)
    });
};

// Generate authenticator setup URI
const generateSetupURI = (email, secret) => {

    const totp = createTOTP(email, secret);

    return totp.toString();
};

// Verify OTP
const verifyOTP = (
    email,
    secret,
    token,
    timestamp = Date.now()
) => {

    if (typeof token !== "string" || !/^\d{6}$/.test(token)) {
        return null;
    }

    const totp = createTOTP(email, secret);

    const delta = totp.validate({
        token,
        timestamp,
        window: 1
    });

    if (delta === null) {
        return null;
    }

    return Math.floor(timestamp / 30000) + delta;
};

module.exports = {
    generateSecret,
    createTOTP,
    generateSetupURI,
    verifyOTP
};