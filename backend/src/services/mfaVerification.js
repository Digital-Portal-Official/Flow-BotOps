const User = require("../models/User");

const {
    decryptSecret
} = require("./mfaEncryption");

const {
    verifyOTP
} = require("./mfaService");

const verifyUserMFA = async (userId, tenantId, otp, redis) => {

    const user = await User.findOne({
        _id: userId,
        tenantId,
        isActive: true,
        mfaEnabled: true
    }).select("+mfaSecret +mfaLastCounter");

    if (!user || !user.mfaSecret) {
        return {
            success: false,
            message: "MFA verification failed"
        };
    }

    const rateKey = `mfa:attempts:${tenantId}:${userId}`;

    // Atomic rate limiting
    const script = `
        local attempts = redis.call("INCR", KEYS[1])

        if attempts == 1 then
            redis.call("EXPIRE", KEYS[1], 300)
        end

        return attempts
    `;

    const attempts = await redis.eval(
        script,
        1,
        rateKey
    );

    if (attempts > 5) {
        return {
            success: false,
            limited: true,
            message: "Too many verification attempts"
        };
    }

    // Decrypt MFA secret
    const secret = decryptSecret(
        user.mfaSecret,
        user.tenantId,
        user._id
    );

    // Verify OTP
    const counter = verifyOTP(
        user.email,
        secret,
        otp
    );

    if (counter === null) {
        return {
            success: false,
            message: "Invalid or expired OTP"
        };
    }

    // Prevent OTP reuse
    const result = await User.updateOne(
        {
            _id: user._id,
            tenantId,
            isActive: true,
            mfaEnabled: true,
            "mfaSecret.encryptedData": user.mfaSecret.encryptedData,
            mfaLastCounter: {
                $lt: counter
            }
        },
        {
            $set: {
                mfaLastCounter: counter,
                mfaVerifiedAt: new Date()
            }
        }
    );

    if (result.modifiedCount !== 1) {
        return {
            success: false,
            message: "OTP already used or invalid"
        };
    }

    return {
        success: true,
        message: "MFA verified successfully"
    };
};

module.exports = {
    verifyUserMFA
};