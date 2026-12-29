const router = require("express").Router();
const {z} = require("zod");
const User = require("../models/User");
const {audit} = require("../ops");
const {verifyPassword} = require("../services/passwordService");
const {generateSecret,generateSetupURI,verifyOTP} = require("../services/mfaService");
const {encryptSecret,decryptSecret} = require("../services/mfaEncryption");
const {verifyUserMFA} = require("../services/mfaVerification");
const password=z.string().min(1).max(128);
const otp=z.string().regex(/^\d{6}$/);
const schemas={
  start:z.object({password}).strict(),
  confirm:z.object({otp}).strict(),
  disable:z.object({password,otp}).strict()
};
router.post("/:action",async (req,res)=>{
  const action=req.params.action;
  if(!Object.hasOwn(schemas,action)) return res.sendStatus(404);
  const {tenantId,_id,email,role,authVersion}=req.user;
  const actor=String(_id);
  const redis=req.app.locals.redis;
  const pending="factor:pending:"+req.sessionId;
  const deny=async(status=403)=>{
    await audit(tenantId,actor,"factor."+action+".denied",undefined,true,req.id);
    return res.status(status).json({message:status===429?"Try again in five minutes.":"Verification failed or setup expired."});
  };

  const input=schemas[action].safeParse(req.body);
  if(!input.success)return deny(400);
  const attempts=await redis.eval("local n=redis.call('incr',KEYS[1]); if n==1 then redis.call('expire',KEYS[1],300) end; return n",1,"factor:"+action+":"+actor);
  if(attempts>5)return deny(429);
  const filter={_id,tenantId,isActive:true,mfaEnabled:action==="disable",
    authVersion:authVersion||{$in:[0,null]}};
  const user=await User.findOne(filter).select("+passwordHash");
  if(!user || (input.data.password && !await verifyPassword(user.passwordHash,input.data.password)))return deny();
  if(action==="start"){
    const secret=generateSecret();
    const encrypted=encryptSecret(secret,tenantId,_id);
    await redis.set(pending,JSON.stringify(encrypted),"EX",300);
    return res.json({uri:generateSetupURI(email,secret)});
  }
  let changes;
  if(action==="confirm"){
    const saved=await redis.get(pending);
    if(!saved)return deny();
    const mfaSecret=JSON.parse(saved);
    const counter=verifyOTP(email,decryptSecret(mfaSecret,tenantId,_id),input.data.otp);
    if(counter===null)return deny();
    changes={mfaEnabled:true,mfaSecret,mfaLastCounter:counter,mfaVerifiedAt:new Date()};
  }else{
    const verified=await verifyUserMFA(_id,tenantId,input.data.otp,redis);
    if(!verified.success)return deny(verified.limited?429:403);
    changes={mfaEnabled:false,mfaSecret:null,mfaLastCounter:-1,mfaVerifiedAt:null};
  }
  const updated=await User.updateOne(filter,{$set:changes,$inc:{authVersion:1}});
  if(updated.modifiedCount!==1)return deny();
  await redis.del(pending,"session:"+req.sessionId,"mfa:session:"+req.sessionId,"userSessions:"+actor);
  await audit(tenantId,actor,"factor."+action,undefined,false,req.id);
  res.json({ok:true});
});
module.exports=router;
