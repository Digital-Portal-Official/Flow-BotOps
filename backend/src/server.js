const express = require("express");
const dotenv = require("dotenv");
const path = require("path");
const cookieParser = require("cookie-parser");

// Load environment variables
dotenv.config({
    path: path.resolve(__dirname, "../../.env"),
    quiet: true
});

// Import configurations
const connectDB = require("./config/database");
const connectRedis = require("./config/redis");
const site = require("./config/site");

// Import routes
const authRoutes = require("./routes/authRoutes");

// Initialize Express
const app = express();
const managed = site.publicSite && process.env.FLOW_MANAGED_PROXY === "1";
if (process.env.NODE_ENV === "production") app.set("trust proxy", managed ? 1 : "loopback");

// Security and middleware
app.disable("x-powered-by");
if(site.publicSite) app.use((req,res,next)=>{
    if(managed && req.method==="GET" && req.path==="/health/ready") return next();
    if(!req.secure || "https://"+req.get("host") !== site.origin ||
        (req.method==="POST" && req.get("origin")!==site.origin)){
        return res.status(403).json({message:"Website origin rejected"});
    }
    next();
});
app.use(require("helmet")({
    contentSecurityPolicy: { directives: {
        "default-src": ["'self'"], "script-src": ["'self'"], "style-src": ["'self'"],
        "frame-ancestors": ["'none'"], "upgrade-insecure-requests": process.env.NODE_ENV === "development" ? null : []
    }}
}));
app.use((req,res,next)=>{
    req.id = require("node:crypto").randomUUID();
    res.set("X-Request-ID",req.id);
    next();
});

app.use(express.json({
    limit: "100kb"
}));

app.use(cookieParser());

// Authentication request protection
app.use("/api", (req, res, next) => {

    res.set("Cache-Control", "no-store");
    if (process.env.NODE_ENV === "production" && !req.secure) return res.sendStatus(403);
    if (req.path.startsWith("/auth/") && req.method === "POST") {
        const action = ["/auth/login","/auth/signup","/auth/logout","/auth/refresh","/auth/factor/start","/auth/factor/confirm","/auth/factor/disable"].includes(req.path) ? req.path : "unknown";
        res.once("finish", () => {
            console.info(JSON.stringify({ request:req.id, action, status:res.statusCode, time:new Date() }));
        });
    }

    if (req.method === "POST") {

        const origin = req.get("Origin");

        if (
            req.get("X-BotOps") !== "1" ||
            (origin && origin !== `${req.protocol}://${req.get("host")}`)
        ) {
            return res.status(403).json({
                message: "Request rejected"
            });
        }
    }

    next();
});

// Server port
const PORT = managed ? Number(process.env.PORT || 5000) : 5000;
if (!Number.isInteger(PORT) || PORT<1 || PORT>65535) throw Error("Invalid HTTP port");

// The private installation uses one sign-in route for all local accounts.
const live = require.main===module && site.local && !site.publicSite
    ? require("./liveWorkspace") : null;
if (live) app.use("/api",live.route);

// Authentication routes
app.use("/api/auth", authRoutes);
if(site.publicSite){
    const view=require("./sampleView");
    if(!view().runs.some(r=>r.status==="success"))throw Error("Public sample unavailable");
    app.post("/api/ops/overview", require("./middleware/authMiddleware").protect, async(req,res)=>{
        if(!req.body || Object.keys(req.body).length) return res.status(400).json({message:"Invalid input"});
        if(await req.app.locals.redis.set("flow:view:"+req.sessionId,"1","EX",600,"NX"))
            await require("./ops").audit(req.user.tenantId,String(req.user._id),"overview.viewed",undefined,false,req.id);
        res.json(view());
    });
    app.use("/api/ops",(_req,res)=>res.status(403).json({message:"Read-only access"}));
} else {
    app.use("/api/ops", require("./routes/operations"));
}
app.get("/health/ready",async(req,res)=>{
    try{
        await require("mongoose").connection.db.command({ping:1});
        if(await app.locals.redis.ping()!=="PONG")throw Error();
        if(site.publicSite && !require("./sampleView")().runs.length)throw Error();
        res.set("Cache-Control","no-store").json({ready:true,liveReady:!!live?.ready()});
    }catch{res.status(503).json({ready:false})}
});
app.get("/signup", (req,res)=>res.sendFile(path.resolve(__dirname,"../../frontend/dist/index.html")));
app.use(express.static(path.resolve(__dirname, "../../frontend/dist")));

// Server status
app.get("/", (req, res) => {

    res.json({
        project: "Flow BotOps",
        status: "Running"
    });

});

// Error handling
app.use((err, req, res, next) => {

    const invalid = err.status === 400 || err.status === 413;

    res.status(invalid ? err.status : 500).json({
        message: invalid ? "Invalid request" : "Internal server error"
    });

});

// Start server
const startServer = async () => {

    try {
        await connectDB();

        app.locals.redis = await connectRedis();

        if(site.publicSite) await require("./services/showcaseAccount")();
        app.listen(PORT, managed ? "0.0.0.0" : "127.0.0.1", () => {

            live?.start();
            console.log("Flow BotOps Backend Started");
            console.log("Listening on port",PORT);

        });

    } catch (error) {

        console.error("Backend startup failed:", error.name);

        process.exit(1);
    }
};

if (require.main === module) startServer();
module.exports = app;
