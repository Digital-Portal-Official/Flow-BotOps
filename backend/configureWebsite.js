// Run on the destination machine. No credentials are accepted on the command line.
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
async function configure(){
  const target=path.resolve(__dirname,"../.env");
  if(fs.existsSync(target))throw Error("Configuration already exists. No changes made.");
  const origin=process.argv[2];
  if(!origin || !/^https:\/\/[a-z0-9.-]+$/.test(origin) || new URL(origin).origin!==origin)
    throw Error("Provide the final HTTPS origin without a trailing slash.");
  const ask=(await import("@inquirer/password")).default;
  const random=()=>crypto.randomBytes(32).toString("hex");
  const config={NODE_ENV:"production",BOTOPS_DEMO:"0",FLOW_PUBLIC_ORIGIN:origin,
    JWT_ACCESS_SECRET:random(),JWT_REFRESH_SECRET:random(),MFA_ENCRYPTION_KEY:random()};
  for (const field of ["MONGO_USER","MONGO_PASSWORD","REDIS_PASSWORD"]){
    const value=await ask({message:field});
    if(!/^[A-Za-z0-9_.~@+%=-]+$/.test(value) || (field!=="MONGO_USER" && value.length<16))
      throw Error("Use a nonempty database username and passwords of 16+ URL-safe characters.");
    config[field]=value;
  }
  const demoPassword=await ask({message:"New shared viewer password (8-128 characters)"});
  if(!/^[A-Za-z0-9_.~@+%=-]{8,128}$/.test(demoPassword)) throw Error("Use 8-128 URL-safe characters");
  config.FLOW_DEMO_PASSWORD=demoPassword;
  fs.writeFileSync(target,Object.entries(config).map(([k,v])=>k+"="+v).join("\n")+"\n",{flag:"wx",mode:0o600});
  console.log("Configuration saved. Back it up privately before enabling signup.");
}
configure().catch(e=>{console.error(e.message);process.exitCode=1});
