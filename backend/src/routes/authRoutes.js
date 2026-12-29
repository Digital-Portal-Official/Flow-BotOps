const express = require("express");

const router = express.Router();

const {
    login,
    signup,
    refresh,
    logout
} = require("../controllers/authController");

const {
    protect
} = require("../middleware/authMiddleware");

// Fixed windows shared by server processes. Count malformed submissions too.
function limitAttempts(action, limit, seconds) {
    return async (req,res,next) => {
        const [count,ttl] = await req.app.locals.redis.eval(
            "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('TTL',KEYS[1])}",
            1, "demo:"+action+":"+req.ip, seconds
        );
        if (count <= limit) return next();
        const wait = Math.max(1,ttl);
        res.set("Retry-After",String(wait));
        return res.status(429).json({message:"Too many attempts. Try again in "+wait+" seconds."});
    };
}

// Authentication routes
router.post("/login", limitAttempts("login", 15, 60), login);

router.post("/signup", limitAttempts("signup", 5, 900), signup);

router.post("/refresh", refresh);

router.post("/logout", logout);
router.use("/factor", protect, (req,res,next) => {
    if (req.user.sharedDemo) return res.status(403).json({message:"Read-only account"});
    next();
}, require("./factor"));

// Protected user profile
router.get("/me", protect, (req, res) => {

    res.status(200).json({
        message: "Authenticated user",
        user: require("../config/site").profile(req.user)
    });

});

module.exports = router;
