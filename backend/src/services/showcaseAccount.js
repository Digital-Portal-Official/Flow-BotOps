const site = require("../config/site");
const User = require("../models/User");
const {hashPassword} = require("./passwordService");

module.exports = async function ensureShowcaseAccount() {
  if (!site.publicSite || site.tenant !== "showcase") throw Error("Website only");
  const identity={tenantId:site.tenant,email:site.sharedEmail};
  const password=process.env.FLOW_DEMO_PASSWORD;
  if(password) {
    if(password.length<8 || password.length>128) throw Error("Invalid demo password length");
    await User.init();
    await User.updateOne(identity,{$setOnInsert:{
      ...identity,role:"viewer",name:"Shared viewer",isActive:true,mfaEnabled:false,
      passwordHash:await hashPassword(password)
    }},{upsert:true,runValidators:true});
  }
  const account=await User.findOne(identity);
  if(!account || !site.permits(account) || account.mfaEnabled || account.name!=="Shared viewer")
    throw Error("Shared viewer unavailable");
};
