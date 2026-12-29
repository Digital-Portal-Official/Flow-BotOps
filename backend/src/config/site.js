// Only a separately configured HTTPS deployment serves public viewers.
const hosted = process.env.NODE_ENV==="production" && process.env.FLOW_MANAGED_PROXY==="1";
const origin = process.env.FLOW_PUBLIC_ORIGIN || (hosted && process.env.RENDER_EXTERNAL_URL) || "";
if(hosted){
  if(!origin || !process.env.FLOW_MONGO_URI || !process.env.FLOW_REDIS_URL)
    throw Error("Missing public origin or managed datastore settings");
  if(!process.env.MFA_ENCRYPTION_KEY && process.env.FLOW_MFA_BASE64){
    const key = Buffer.from(process.env.FLOW_MFA_BASE64,"base64");
    if(key.length!==32)throw Error("Invalid generated key");
    process.env.MFA_ENCRYPTION_KEY=key.toString("hex");
  }
}
const publicSite = Boolean(origin);
const local = process.env.NODE_ENV === "development" && process.env.BOTOPS_DEMO === "1";
const tenant = publicSite ? "showcase" : local ? "demo" : null;
if (publicSite) {
  const url = new URL(origin);
  if (process.env.NODE_ENV !== "production" || process.env.BOTOPS_DEMO !== "0" ||
      url.protocol !== "https:" || url.origin !== origin ||
      ![process.env.JWT_ACCESS_SECRET,process.env.JWT_REFRESH_SECRET].every(v=>v?.length>=32) ||
      process.env.JWT_ACCESS_SECRET===process.env.JWT_REFRESH_SECRET ||
      !/^[a-f0-9]{64}$/i.test(process.env.MFA_ENCRYPTION_KEY || "")) {
    throw Error("Invalid public site configuration");
  }
}
function permits(user){
  if(!user || !user.isActive)return false;
  if(publicSite)return user.tenantId===tenant && user.role==="viewer";
  return user.tenantId!=="showcase" && (user.tenantId!=="demo" || local);
}
// The reserved identity is shared with clients. Derive its permissions
// from the stored identity on every request, including requests after refresh.
const sharedEmail = publicSite && process.env.FLOW_DEMO_EMAIL
  ? require("zod").z.email().parse(process.env.FLOW_DEMO_EMAIL.trim().toLowerCase())
  : "admin@gmail.com";
function sharedDemo(user) {
  return user.tenantId === tenant && user.email === sharedEmail;
}
function sessionRole(user) {
  return sharedDemo(user) ? "viewer" : user.role;
}
function profile(user) {
  const shared = sharedDemo(user);
  return {
    id:user._id, tenantId:user.tenantId, role:sessionRole(user),
    name:shared ? "Shared viewer" : user.name,
    email:user.email, mfaEnabled:user.mfaEnabled, sharedDemo:shared
  };
}
module.exports={origin,publicSite,local,tenant,permits,sharedEmail,sharedDemo,sessionRole,profile};
