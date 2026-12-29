require("dotenv").config({
    path: "../.env",
    quiet: true
});

const assert = require("node:assert/strict");

const {
    requirePermission
} = require("./src/middleware/authMiddleware");

const checkPermission = (role, permission, expected) => {

    const req = {
        user: { role }
    };

    let result;

    const res = {
        status(code) {
            result = code;
            return this;
        },

        json() {
            return this;
        }
    };

    const next = () => {
        result = 200;
    };

    requirePermission(permission)(req, res, next);

    assert.equal(result, expected);

    console.log(
        `${role} | ${permission} | ${result} | PASSED`
    );
};

try {

    console.log("\nTesting Admin Permissions");

    checkPermission("admin", "MANAGE_USERS", 200);
    checkPermission("admin", "MANAGE_VAULT", 200);
    checkPermission("admin", "KILL_SWITCH", 200);
    checkPermission("admin", "APPROVE_SCRIPT", 403);

    console.log("\nTesting Reviewer Permissions");

    checkPermission("reviewer", "APPROVE_SCRIPT", 200);
    checkPermission("reviewer", "VIEW_AUDIT_LOGS", 200);
    checkPermission("reviewer", "MANAGE_VAULT", 403);
    checkPermission("reviewer", "RUN_BOT", 403);

    console.log("\nTesting Operator Permissions");

    checkPermission("operator", "RUN_BOT", 200);
    checkPermission("operator", "CREATE_SCRIPT", 200);
    checkPermission("operator", "MANAGE_USERS", 403);
    checkPermission("operator", "MANAGE_VAULT", 403);
    checkPermission("operator", "KILL_SWITCH", 403);
    checkPermission("operator", "APPROVE_SCRIPT", 403);

    console.log("\nTesting Unknown Role");

    checkPermission("unknown", "MANAGE_USERS", 403);

    console.log("\nAll RBAC unit tests passed successfully");

} catch (error) {

    console.error("RBAC test failed:", error.message);
    process.exitCode = 1;
}