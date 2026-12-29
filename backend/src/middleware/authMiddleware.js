const site = require("../config/site");
const User = require("../models/User");
const tokens = require("../services/tokenService");
const permissions = require("../config/permissions");

// Authentication middleware
const protect = async (req, res, next) => {

    try {

        const token = req.cookies.accessToken;

        if (!token) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        const decoded = tokens.verifyAccessToken(token);

        const redis = req.app.locals.redis;

        const session = await redis.exists(
            `session:${decoded.sid}`
        );

        if (!session) {
            return res.status(401).json({
                message: "Session expired or revoked"
            });
        }

        const user = await User.findOne({
            _id: decoded.sub,
            tenantId: decoded.tenantId
        });

        if (!site.permits(user)) {

            return res.status(401).json({
                message: "Access denied"
            });
        }

        if (decoded.role !== site.sessionRole(user) || (decoded.av || 0) !== (user.authVersion || 0)) {
            return res.status(401).json({message:"Please sign in again"});
        }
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

        // Pass only the effective identity to downstream authorization checks.
        req.user = { ...site.profile(user), _id:user._id, authVersion:user.authVersion };
        req.sessionId = decoded.sid;

        next();

    } catch (error) {

        return res.status(401).json({
            message: "Invalid or expired token"
        });
    }
};

// Role-based authorization
const authorize = (...allowedRoles) => {

    return (req, res, next) => {

        if (!req.user ||
            !allowedRoles.includes(req.user.role)) {

            return res.status(403).json({
                message: "Insufficient permissions"
            });
        }

        next();
    };
};

// Permission-based authorization
const requirePermission = (permission) => {

    return (req, res, next) => {

        if (!req.user) {
            return res.status(401).json({
                message: "Authentication required"
            });
        }

        const role = req.user.role;

        if (!Object.hasOwn(permissions, role)) {

            return res.status(403).json({
                message: "Invalid role"
            });
        }

        if (!permissions[role].includes(permission)) {

            return res.status(403).json({
                message: "Permission denied"
            });
        }

        next();
    };
};

module.exports = {
    protect,
    authorize,
    requirePermission
};
