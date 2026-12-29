import React from "react";
import {Activity,ArrowLeft,ArrowRight,CheckCircle2,Workflow,CalendarDays,History,Timer,ShieldCheck} from "lucide-react";
import {statistics,seconds,requested,finished,duration} from "./metrics.mjs";

export function date(value) {
  if (!value) return "Not recorded";
  const time=new Date(value);
  const today=new Date(), yesterday=new Date();
  yesterday.setDate(today.getDate()-1);
  const day=time.toDateString()===today.toDateString()?"Today":time.toDateString()===yesterday.toDateString()?"Yesterday":
    time.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric"});
  return day+" · "+time.toLocaleTimeString("en-GB",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
}
export function Overview({runs,bots,sample,inspect,children}) {
  const {days,rate,passed,total,timed,mean}=statistics(runs,sample);
  const peak=Math.max(1,...days.map(d=>d.count));
  const example=sample && runs.find(r=>r.status==="success");
  const label=d=>d.toLocaleDateString("en-GB",{day:"numeric",month:"short"});
  const metrics=[
    ["Total bots",new Set(bots.map(b=>b.name)).size,Workflow,"Unique automations"],
    [sample?"Recorded runs":"Recent runs",runs.length,History,runs.filter(r=>r.status==="cancelled").length+" cancelled"],
    ["Success rate",rate,CheckCircle2,total?passed+" of "+total+" completed":"No completed runs"],
    ["Avg. run time",seconds(mean),Timer,timed?timed+" timed "+(timed===1?"run":"runs"):"No timings yet"]
  ];
  return <>
    <div className="scope">
      <span>{sample && <b>Sample data</b>} {sample?"Recorded browser test · Synthetic credentials":"Based on up to 100 recent runs"}</span>
      {example && <button onClick={()=>inspect(example)}>Inspect run <ArrowRight size={16}/></button>}
    </div>
    <section className="metrics">{metrics.map(([key,value,Icon,description])=>
      <div key={key}><span><Icon size={16}/>{key}</span><strong>{value}</strong><small>{description}</small></div>)}
    </section>
    <div className="summary"><section className="panel chart">
      <header><h2>Run activity</h2><span><CalendarDays size={15}/> {label(days[0].day)} – {label(days[6].day)} {days[6].day.getFullYear()}</span></header>
      {runs.length ? <div className="bars" role="list" aria-label="Run requests by day">
        {days.map(({day,count})=><div key={day.toISOString()} role="listitem" aria-label={label(day)+", "+count+" requests"}>
          <b>{count}</b><svg width="28" height="85" viewBox="0 0 28 85" aria-hidden="true"><rect y={85-85*count/peak} height={85*count/peak} width="28" rx="4" fill="currentColor"/></svg><span>{label(day)}</span>
        </div>)}
      </div> : <p>No run requests recorded.</p>}
      <small>Requests by day · Local time{total>0?" · Success rate excludes cancellations and unfinished runs.":""}</small>
    </section>{children}</div>
  </>;
}
const reasons={
  queue:"The run could not be queued.",
  preparation:"The worker could not prepare the approved task.",
  execution:"The browser task did not complete.",
  recording:"The worker could not record completion."
};
function LiveResult({run}) {
  const [now,tick] = React.useState(Date.now);
  const active = run.status === "active";
  const pending = active || run.status === "queued";
  React.useEffect(()=>{
    if (!pending) return;
    const id = setInterval(()=>tick(Date.now()),1000);
    return ()=>clearInterval(id);
  },[pending]);
  const elapsed = Math.max(0, Math.floor((now-Date.parse(run.started || requested(run)))/1000));
  const success = run.status === "success";
  const Icon = success ? CheckCircle2 : pending ? Timer : Activity;
  const title = {
    queued:"Waiting for the worker", active:"Checking portal status",
    success:"Portal status verified",failed:"Check failed",cancelled:"Check cancelled"
  }[run.status];
  const description = {
    queued:"The request is in the queue. This page updates automatically.",
    active:"The worker is processing the signed test workflow. This page updates automatically.",
    success:"The browser signed in with synthetic credentials and found the Ready response.",
    failed:reasons[run.failureStage] || "Review the run details before trying again.",
    cancelled:"The request was cancelled. No successful result was recorded."
  }[run.status];
  return <section className={"liveResult "+run.status}>
    <Icon size={28} aria-hidden="true"/>
    <div aria-live="polite"><h2>{title}</h2><p>{description}</p></div>
    <strong>{pending ? elapsed+" s" : seconds(duration(run))}</strong>
  </section>;
}

export function Details({run,bot,sample,recording,close,badge,origin}){
  const done=finished(run);
  const outcome=run.status==="success"?(sample?"Portal status verified":"Run completed"):
    run.status==="failed"?"Run failed":run.status==="cancelled"?(sample&&!run.started?"Cancelled before execution":"Run cancelled"):"In progress";
  const steps=[
    [recording?"Sample approval recorded":"Approval recorded",bot?.approved || (bot?.status==="approved" && bot.updatedAt)],
    ["Run requested",requested(run)],["Worker started",run.started],[outcome,done]
  ].filter(([,t])=>t);
  return <>
    <button autoFocus className="link return" aria-label="Close" title="Close run details" onClick={close}><ArrowLeft size={16}/>Back to {origin.toLowerCase()}</button>
    <div className="scope"><h2>{bot?.name || "Unavailable automation"} · v{run.version}</h2>{badge(run.status)}</div>
    {recording && <LiveResult key={run._id} run={run}/>}
    <div className="detailGrid">
      <section className="panel"><header><h2><Activity size={18}/> Run timeline</h2></header>
        <ol className="steps">{steps.map(([text,time])=><li key={text}>{text}<time dateTime={time}>{date(time)}</time></li>)}</ol>
      </section>
      <section className="panel"><header><h2><ShieldCheck size={18}/> Run information</h2></header>
        <dl>{[
          ["Run ID",run._id],["Approver",sample?"Independent reviewer · Sample data":bot?.reviewer || "Not recorded"],
          ["Scheduled for",date(run.due)],["Duration",recording&&!done?"Pending":duration(run)==null?(sample&&run.status==="cancelled"?"Did not start":"Not recorded"):seconds(duration(run))],
          ["Error reason",run.status==="failed"?(reasons[run.failureStage]||"Not recorded"):"None recorded"]
        ].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
      </section>
    </div>
  </>;
}
