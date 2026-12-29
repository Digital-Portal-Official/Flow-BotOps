const User = require("../models/User");
const { verifyPassword, hashPassword } = require("../services/passwordService");
const tokens = require("../services/tokenService");
const { verifyUserMFA } = require("../services/mfaVerification");
const { z } = require("zod");

const site = require("../config/site");
const isDemoMode = () => site.local;

// Input validation
const loginSchema = z.object({
    email: z.string().trim().email().max(254),
    password: z.string().min(1).max(128),
    tenantId: z.string().trim().min(1).max(100).optional(),
    otp: z.string().regex(/^\d{6}$/).optional()
}).strict();

// Cookie configuration
const cookieOptions = {
    httpOnly: true,
    secure: !isDemoMode(),
    sameSite: "strict"
};

const setTokenCookies = (res, pair) => {

    res.cookie("accessToken", pair.accessToken, {
        ...cookieOptions,
        maxAge: 900000,
        path: "/"
    });

    res.cookie("refreshToken", pair.refreshToken, {
        ...cookieOptions,
        maxAge: 604800000,
        path: "/api/auth"
    });
};

const signup = async (req,res) => {
    if (!site.tenant) return res.sendStatus(404);
    const parsed = z.object({
        email: z.string().trim().email().max(254).toLowerCase(),
        password: z.string().min(8).max(128)
    }).strict().safeParse(req.body);
    if (!parsed.success) return res.status(400).json({message:"Enter a valid email and a password with 8 to 128 characters."});
    const {email,password}=parsed.data;
    const conflict = () => res.status(409).json({
        message: "This email is unavailable. Sign in or use another email."
    });
    if (email === site.sharedEmail) return conflict();
    let user;
    try {
        user = await User.create({
            email, passwordHash: await hashPassword(password), tenantId: site.tenant,
            role: "viewer", name: "Demo viewer", isActive: true, mfaEnabled: false
        });
    } catch (error) {
        if (error.code === 11000) return conflict();
        throw error;
    }
    const pair = await tokens.createSession(user, req.app.locals.redis);
    setTokenCookies(res, pair);
    return res.status(201).json({message:"Account created"});
};

const login = async (req, res) => {

    try {

        const result = loginSchema.safeParse(req.body);

        if (!result.success) {
            return res.status(400).json({
                message: "Invalid input"
            });
        }

        const { email, password, otp } = result.data;

        const tenantId = result.data.tenantId || site.tenant;

        const denied = () => res.status(401).json({
            message: "Invalid credentials"
        });

        if (!tenantId || (site.publicSite && tenantId !== site.tenant) ||
            (tenantId === "demo" && !isDemoMode())) {
            return denied();
        }

        const user = await User.findOne({email:email.toLowerCase(),tenantId}).select("+passwordHash");

        if (!site.permits(user)) {
            return denied();
        }

        if (user.lockUntil && user.lockUntil > new Date()) {
            return denied();
        }

        // Password verification
        const validPassword = await verifyPassword(
            user.passwordHash,
            password
        );

        // Account lockout
        if (!validPassword) {

            const updatedUser = await User.findOneAndUpdate(
                {
                    _id: user._id,
                    tenantId
                },
                {
                    $inc: { failedAttempts: 1 }
                },
                { returnDocument: "after" }
            );

            if (updatedUser && updatedUser.failedAttempts >= 5) {

                await User.updateOne(
                    {
                        _id: user._id,
                        tenantId,
                        failedAttempts: { $gte: 5 }
                    },
                    {
                        $set: {
                            lockUntil: new Date(Date.now() + 900000),
                            failedAttempts: 0
                        }
                    }
                );
            }

            return denied();
        }

        const redis = req.app.locals.redis;

        if (user.mfaEnabled) {

            if (!otp) {
                return res.status(401).json({
                    message: "MFA verification required",
                    mfaRequired: true
                });
            }

            const verification = await verifyUserMFA(
                user._id,
                user.tenantId,
                otp,
                redis
            );

            if (!verification.success) {
                return res.status(
                    verification.limited ? 429 : 401
                ).json({
                    message: verification.message
                });
            }
        }

        // Reset failed login attempts
        const currentUser = await User.findOneAndUpdate(
            {
                _id: user._id,
                tenantId,
                isActive: true,
                passwordHash: user.passwordHash,
                role: user.role,
                mfaEnabled: user.mfaEnabled,
                $or: [
                    { lockUntil: null },
                    { lockUntil: { $lte: new Date() } }
                ]
            },
            {
                $set: {
                    failedAttempts: 0,
                    lockUntil: null
                }
            },
            { returnDocument: "after" }
        );

        if (!currentUser) {
            return denied();
        }

        // Create JWT session
        const pair = await tokens.createSession(
            currentUser,
            redis
        );

        if (currentUser.mfaEnabled) {

            const decoded = tokens.verifyAccessToken(
                pair.accessToken
            );

            await redis.set(
                `mfa:session:${decoded.sid}`,
                String(currentUser._id),
                "EX",
                604800
            );
        }

        setTokenCookies(res, pair);

        return res.status(200).json({
            message: "Login successful",
            user: site.profile(currentUser)
        });

    } catch (error) {

        console.error("Login error:", error.name);

        return res.status(500).json({
            message: "Internal server error"
        });
    }
};

// Refresh token controller
const refresh = async (req, res) => {

    try {

        const refreshToken = req.cookies.refreshToken;

        if (!refreshToken) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        const decoded = tokens.verifyRefreshToken(
            refreshToken
        );

        const user = await User.findOne({
            _id: decoded.sub,
            tenantId: decoded.tenantId
        });

        if (!site.permits(user) || (decoded.av || 0)!==(user.authVersion || 0)) {

            return res.status(401).json({
                message: "Invalid session"
            });
        }

        const redis = req.app.locals.redis;

        if (user.mfaEnabled) {

            const verified = await redis.get(
                `mfa:session:${decoded.sid}`
            );

            if (verified !== String(user._id)) {

                return res.status(401).json({
                    message: "MFA authentication required"
                });
            }
        }

        const pair = await tokens.rotateRefreshToken(
            refreshToken,
            user,
            redis
        );

        setTokenCookies(res, pair);

        return res.status(200).json({
            message: "Token refreshed successfully"
        });

    } catch (error) {

        return res.status(401).json({
            message: "Invalid or expired session"
        });
    }
};

// Logout controller
const logout = async (req, res) => {

    try {

        const redis = req.app.locals.redis;
        const sessions = new Set();

        try {
            const decoded = tokens.verifyRefreshToken(
                req.cookies.refreshToken
            );

            sessions.add(decoded.sid);

        } catch {}

        try {
            const decoded = tokens.verifyAccessToken(
                req.cookies.accessToken
            );

            sessions.add(decoded.sid);

        } catch {}

        for (const sid of sessions) {

            await redis.del(
                `session:${sid}`,
                `mfa:session:${sid}`
            );
        }

        res.clearCookie("accessToken", {
            ...cookieOptions,
            path: "/"
        });

        res.clearCookie("refreshToken", {
            ...cookieOptions,
            path: "/api/auth"
        });

        return res.status(200).json({
            message: "Logout successful"
        });

    } catch (error) {

        return res.status(500).json({
            message: "Logout failed"
        });
    }
};

module.exports = {
    login,
    signup,
    refresh,
    logout
};
