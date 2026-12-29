const fs=require("node:fs");
const path=require("node:path");
const {z}=require("zod");
const time=z.string().datetime();
const schema=z.object({
  action:z.literal("check-status"),
  version:z.number().int().positive(),
  approved:time,
  runs:z.array(z.object({
    status:z.enum(["cancelled","success"]),
    created:time,due:time,started:time.optional(),finished:time
  })).min(1).max(20)
});
// Restrict public data to a projection of the controlled browser test.
// No tenant database queries or worker access are needed to view the result.
module.exports=function sampleView(){
  const file=path.join(__dirname,"sample.json");
  if(!fs.existsSync(file))return {sample:true,runs:[],bots:[],counts:{}};
  const result=schema.parse(JSON.parse(fs.readFileSync(file,"utf8")));
  const bot={_id:"portal-check",name:"Portal status check",status:"approved",
    version:result.version,action:result.action,approved:result.approved};
  const runs=result.runs.map((item,i)=>({...item,_id:"sample-"+i,bot:bot._id,version:bot.version}));
  const counts={};
  for(const run of runs)counts[run.status]=(counts[run.status]||0)+1;
  return {sample:true,bots:[bot],runs,counts};
};
