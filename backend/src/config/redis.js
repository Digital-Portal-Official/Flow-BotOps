const Redis = require("ioredis");

const connectRedis = async () => {
    const remote = require("./site").publicSite && process.env.FLOW_REDIS_URL;
    if (!remote && !process.env.REDIS_PASSWORD) {
        throw new Error("Redis configuration missing");
    }

    const options = {
        lazyConnect: true,
        connectTimeout: 5000,
        maxRetriesPerRequest: 1,
        retryStrategy: attempt => attempt <= 8 ? Math.min(attempt * 500,3000) : null
    };
    const redis = remote ? new Redis(remote, options) : new Redis({
        ...options, host:"127.0.0.1", port:6379,
        db:require("./site").publicSite ? 9 : 0,
        password:process.env.REDIS_PASSWORD
    });

    redis.on("error", () => {
        console.error("Redis connection error");
    });

    await redis.connect();

    const response = await redis.ping();

    if (response !== "PONG") {
        throw new Error("Redis health check failed");
    }

    console.log("Redis connected successfully");

    return redis;
};

module.exports = connectRedis;
