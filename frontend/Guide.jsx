import React, {useState} from "react";
import {ArrowRight, ArrowLeft, ShieldCheck, Workflow, MonitorCheck, FileCheck2} from "lucide-react";
import {Brand} from "./Identity";
import {date} from "./Overview";
import {seconds,duration} from "./metrics.mjs";
import "./guide.css";

const stages = [
  [Workflow,"Automation","Define the portal check","The workflow opens a test portal and checks its status. Each change creates a new version so reviewers can identify exactly what will run."],
  [ShieldCheck,"Approval","Review the version","A separate reviewer checks the action and its destination. Approval signs that version. A changed version needs another review."],
  [MonitorCheck,"Run","Open an isolated browser","The worker verifies the approved version and starts a disposable browser. The recorded check used generated credentials and a local test portal."],
  [FileCheck2,"Result","Read the outcome","The successful check found the portal ready. A separate scheduled request was cancelled before it started. A cancelled request has no browser duration."]
];

function Walkthrough({sample,inspect}) {
  const [step, choose] = useState(0);
  const run = sample?.runs.find(r=>r.status==="success");
  const bot = run && sample.bots.find(b=>b._id===run.bot);
  const [Icon, label, title, text] = stages[step];
  const facts = bot && [
    bot.name+" · Version "+bot.version,
    "Approved · "+date(bot.approved),
    "Started · "+date(run.started),
    "Portal status verified · "+seconds(duration(run))
  ];
  return <section className="walkthrough">
    <nav aria-label="Walkthrough steps">{stages.map(([Symbol,name],i)=>
      <button key={name} aria-current={i===step?"step":undefined} onClick={()=>choose(i)}>
        <Symbol size={17} aria-hidden="true"/>{name}
      </button>)}</nav>
    <div className="lesson" aria-live="polite">
      <span><Icon size={18}/> {label} · {step+1} of 4</span>
      <h2>{title}</h2>
      <p>{text}</p>
      {facts && <strong>Sample data · {facts[step]}</strong>}
    </div>
    <div className="guideActions">
      <button className="ghost" disabled={step===0} onClick={()=>choose(step-1)}><ArrowLeft size={15}/> Back</button>
      {step<3 ? <button onClick={()=>choose(step+1)}>Next step <ArrowRight size={15}/></button> :
        run && inspect ? <button onClick={()=>inspect(run)}>Open run details <ArrowRight size={15}/></button> :
        <button onClick={()=>choose(0)}>Start again</button>}
    </div>
  </section>;
}

const topics = [
  ["How do I get started?", "Sign in with your own account. New accounts open with read-only access to sample runs. If you already enabled two-step verification, enter your current code when prompted."],
  ["Where can I find a specific run?", "Open Runs and search by automation name or run ID. Choose a status to narrow the list. Select the automation name to see the approval, timing and outcome."],
  ["How are the dashboard numbers calculated?", "Success rate is successful runs divided by successful and failed runs combined. Average time uses completed runs with both timestamps. The sample chart covers seven days ending on the latest recorded request."],
  ["Why is a duration missing?", "A request cancelled before the browser starts has no execution time. Older records may also lack a start or finish timestamp."],
  ["Can I run a bot or enter portal credentials?", "Viewer accounts can inspect recorded examples only. Never enter real portal credentials in a sample workflow."],
  ["What if I cannot sign in?", "Check the email address and password. After five failed attempts, wait 15 minutes before trying again. If you still need help, contact the team that provided your account. Never share a password or verification code."]
];

export function Help({sample,inspect}) {
  return <div className="guide">
    <h2>Follow a portal check</h2>
    <p>Walk through a recorded example, one step at a time. No browser job starts here.</p>
    <Walkthrough sample={sample} inspect={inspect}/>
    <h2>Common questions</h2>
    {topics.map(([question,answer])=><details key={question}>
      <summary>{question}</summary><p>{answer}</p>
    </details>)}
  </div>;
}

export function PublicPage() {
  return <div className="publicPage">
    <header>
      <a href="/" aria-label="Flow BotOps home"><Brand/></a>
      <nav><a href="/">Sign in</a></nav>
    </header>
    <main><h1>Help</h1><Help/></main>
  </div>;
}
