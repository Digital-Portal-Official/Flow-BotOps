const permissions = Object.freeze({
    viewer: Object.freeze([]),

    admin: Object.freeze([
        "MANAGE_USERS",
        "MANAGE_VAULT",
        "CREATE_SCRIPT",
        "RUN_BOT",
        "VIEW_AUDIT_LOGS",
        "KILL_SWITCH"
    ]),

    reviewer: Object.freeze([
        "APPROVE_SCRIPT",
        "VIEW_AUDIT_LOGS"
    ]),

    operator: Object.freeze([
        "CREATE_SCRIPT",
        "RUN_BOT"
    ])

});

module.exports = permissions;
