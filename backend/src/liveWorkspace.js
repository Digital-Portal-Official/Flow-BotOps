// Private development build only. Keep the isolated worker's database, queue
// and token keys separate. The browser has exactly one origin and login form.
const {fork}=require("node:child_process");
const crypto=require("node:crypto");
const http=require("node:http");
const path=require("node:path");
const os=require("node:os");
const email="presenter@example.test";
const id="flow-live-"+crypto.randomUUID();
const socketPath=process.platform==="win32" ? "\\\\.\\pipe\\"+id : path.join(os.tmpdir(),id+".sock");
const internalKey=crypto.randomBytes(32).toString("hex");
let child,ready=false;

function start(){
  if(child) return;
  child=fork(path.resolve(__dirname,"../presenter.js"),[],{
    windowsHide:true,stdio:["ignore","inherit","inherit","ipc"]
  });
  child.on("message",msg=>{
    if(msg==="ready"){ready=true;console.log("Local operator ready");}
  });
  child.on("exit",()=>{child=null;ready=false;});
  child.on("error",()=>console.error("Local operator unavailable"));
  child.send({socketPath,internalKey});
}

function route(req,res,next){
  const login = req.path.toLowerCase().replace(/\/$/,"")==="/auth/login";
  const signup = req.path.toLowerCase().replace(/\/$/,"")==="/auth/signup";
  const address=typeof req.body?.email==="string" ? req.body.email.trim().toLowerCase() : "";
  if(signup && address===email) return res.status(409).json({message:"This email is unavailable."});
  if(login || signup) {
    if(signup || address!==email){
      // Switch back to the client service only if it issues a new session.
      const send=res.json.bind(res);
      res.json=body=>{
        if(res.statusCode<300 && res.getHeader("set-cookie"))res.clearCookie("flowLive",{path:"/"});
        return send(body);
      };
      return next();
    }
  } else if(req.cookies.flowLive!=="1") return next();
  // The cookie selects a service only. Every private request still needs
  // its own valid signed token, Redis session and operator identity.
  const unavailable=()=>{if(!res.headersSent) res.status(503).json({message:"Live workspace is starting. Try again shortly."})};
  if(!ready){start();return unavailable()}
  const body=req.method==="POST"?JSON.stringify(req.body||{}):"";
  const upstream=http.request({
    socketPath,path:"/api"+req.path,method:req.method,timeout:15000,
    headers:{host:"localhost","x-flow-internal":internalKey,"x-botops":"1",
      "content-type":"application/json","content-length":Buffer.byteLength(body),
      cookie:req.headers.cookie||""}
  },reply=>{
    res.status(reply.statusCode);
    res.set("Content-Type",reply.headers["content-type"]||"application/json");
    if(reply.headers["retry-after"])res.set("Retry-After",reply.headers["retry-after"]);
    if(reply.headers["set-cookie"]){
      res.setHeader("Set-Cookie",reply.headers["set-cookie"]);
      if(login && reply.statusCode===200)res.cookie("flowLive","1",{httpOnly:true,sameSite:"strict",maxAge:604800000});
      if(req.path==="/auth/logout")res.clearCookie("flowLive",{path:"/"});
    }
    reply.pipe(res);
  });
  upstream.on("timeout",()=>upstream.destroy());
  upstream.on("error",unavailable);
  upstream.end(body);
}
module.exports={start,route,ready:()=>ready};
