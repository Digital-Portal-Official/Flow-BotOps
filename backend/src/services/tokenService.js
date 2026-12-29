const jwt = require("jsonwebtoken");
const crypto = require("crypto");

const ACCESS_SECRET = process.env.JWT_ACCESS_SECRET;
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET;

if (!ACCESS_SECRET || !REFRESH_SECRET) {
    throw new Error("JWT secrets missing");
}

const ISSUER = "flow-botops";
const REFRESH_TTL = 7 * 24 * 60 * 60;

const generateAccessToken = (user, sessionId) => {
    return jwt.sign(
        {
            sub: String(user._id),
            tenantId: user.tenantId,
            role: require("../config/site").sessionRole(user),
            av: user.authVersion || 0,
            sid: sessionId
        },
        ACCESS_SECRET,
        {
            expiresIn: "15m",
            algorithm: "HS256",
            issuer: ISSUER,
            audience: "botops-api"
        }
    );
};

const verifyAccessToken = (token) => {
    return jwt.verify(token, ACCESS_SECRET, {
        algorithms: ["HS256"],
        issuer: ISSUER,
        audience: "botops-api"
    });
};

const generateRefreshToken = (user, sessionId, tokenId) => {
    return jwt.sign(
        {
            sub: String(user._id),
            tenantId: user.tenantId,
            av: user.authVersion || 0,
            sid: sessionId
        },
        REFRESH_SECRET,
        {
            expiresIn: REFRESH_TTL,
            algorithm: "HS256",
            issuer: ISSUER,
            audience: "botops-refresh",
            jwtid: tokenId
        }
    );
};

const verifyRefreshToken = (token) => {
    return jwt.verify(token, REFRESH_SECRET, {
        algorithms: ["HS256"],
        issuer: ISSUER,
        audience: "botops-refresh"
    });
};

const createSession = async (user, redis) => {
    const sessionId = crypto.randomUUID();
    const index = "userSessions:" + user._id;
    await redis.multi().zremrangebyscore(index,0,Date.now()-REFRESH_TTL*1000)
        .zadd(index,Date.now(),sessionId).expire(index,REFRESH_TTL).exec();
    const tokenId = crypto.randomUUID();

    const accessToken = generateAccessToken(user, sessionId);

    const refreshToken = generateRefreshToken(
        user,
        sessionId,
        tokenId
    );

    await redis.set(
        `session:${sessionId}`,
        tokenId,
        "EX",
        REFRESH_TTL
    );

    return {
        accessToken,
        refreshToken
    };
};

const rotateRefreshToken = async (token, user, redis) => {
    const decoded = verifyRefreshToken(token);

    if (
        decoded.sub !== String(user._id) ||
        decoded.tenantId !== user.tenantId ||
        (decoded.av || 0) !== (user.authVersion || 0) ||
        !user.isActive
    ) {
        throw new Error("Invalid session");
    }

    const newTokenId = crypto.randomUUID();

    const script = `
        local current = redis.call("GET", KEYS[1])

        if not current then
            return 0
        end

        if current ~= ARGV[1] then
            redis.call("DEL", KEYS[1])
            return -1
        end

        redis.call("SET", KEYS[1], ARGV[2], "EX", ARGV[3])
        return 1
    `;

    const result = await redis.eval(
        script,
        1,
        `session:${decoded.sid}`,
        decoded.jti,
        newTokenId,
        String(REFRESH_TTL)
    );

    if (result !== 1) {
        throw new Error("Invalid or reused refresh token");
    }

    const index = "userSessions:" + user._id;
    await redis.multi().zadd(index,Date.now(),decoded.sid).expire(index,REFRESH_TTL).exec();
    return {
        accessToken: generateAccessToken(user, decoded.sid),
        refreshToken: generateRefreshToken(
            user,
            decoded.sid,
            newTokenId
        )
    };
};

const revokeSession = async (sessionId, redis) => {
    await redis.del(`session:${sessionId}`);
};

module.exports = {
    createSession,
    verifyAccessToken,
    verifyRefreshToken,
    rotateRefreshToken,
    revokeSession
};
