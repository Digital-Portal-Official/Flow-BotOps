const mongoose = require("mongoose");

const connectDB = async () => {
    const publicSite = require("./site").publicSite;
    const remote = publicSite && process.env.FLOW_MONGO_URI;
    const username = process.env.MONGO_USER;
    const password = process.env.MONGO_PASSWORD;

    if (!remote && (!username || !password)) {
        throw new Error("MongoDB configuration missing");
    }

    await mongoose.connect(
        remote || "mongodb://127.0.0.1:27017/",
        {
            dbName: publicSite ? "flow_showcase" : "flow_botops",
            ...(remote ? {} : {user:username,pass:password,authSource:"admin"}),
            serverSelectionTimeoutMS: 5000
        }
    );

    await mongoose.connection.db.admin().ping();

    console.log("MongoDB connected successfully");
};

module.exports = connectDB;
