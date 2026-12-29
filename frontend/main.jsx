import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { QRCodeSVG } from "qrcode.react";
import {
  Workflow,
  LayoutDashboard,
  LockKeyhole,
  History,
  ShieldCheck,
  Bell,
  Users,
  BookOpen,
  LogOut,
  Clock,
  Activity,
} from "lucide-react";
import "./style.css";
import "./theme.css";
import { Brand } from "./Identity";
import AuthPage from "./Signup";
import { Help, PublicPage } from "./Guide";
import {
  ArrowRight,
  Inbox,
  Menu,
  X,
  ChevronRight,
  Search,
  CheckCircle2,
  CalendarClock,
  CircleX,
} from "lucide-react";
const views = {
  Overview: LayoutDashboard,
  Vault: LockKeyhole,
  Automations: Workflow,
  Runs: History,
  Audit: ShieldCheck,
  Alerts: Bell,
  Access: Users,
  Help: BookOpen,
};
import { Overview, Details, date } from "./Overview";
import { seconds, duration } from "./metrics.mjs";
let refresh;
async function api(path, data, retry = true) {
  const response = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    headers: { "X-BotOps": "1", "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (response.status === 401 && retry && path !== "auth/login") {
    refresh ||= api("auth/refresh", {}, false).finally(()=>{refresh=null});
    await refresh;
    return api(path, data, false);
  }
  const result = await response.json().catch(()=>({message:response.status===429?"Too many requests. Try again later.":"The service is unavailable. Please try again."}));
  if (
    path === "auth/login" &&
    response.status === 401 &&
    result.mfaRequired === true
  )
    return { mfaRequired: true };
  if (!response.ok)
    throw Object.assign(Error(result.message), { status: response.status });
  return result;
}
function Table({ heads, rows, empty = "No records yet", detail, runList=false }) {
  const [index, setIndex] = useState(0);
  const pages = Math.ceil(rows.length/10);
  const current = Math.min(index, Math.max(0,pages-1));
  return (
    <div className={runList?"table runTable":"table"}>
      <table>
        <thead>
          <tr>
            {heads.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.slice(current*10,current*10+10).map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} data-label={heads[j]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {pages>1 && <div className="pager">
        <button className="ghost" disabled={!current} onClick={()=>setIndex(current-1)}>Previous</button>
        <span>Page {current+1} of {pages}</span>
        <button className="ghost" disabled={current+1>=pages} onClick={()=>setIndex(current+1)}>Next</button>
      </div>}
      {!rows.length && (
        <div className="empty">
          <Inbox size={30} />
          <b>{empty}</b>
          {detail && <span>{detail}</span>}
        </div>
      )}
    </div>
  );
}
const badge = (x) => <span className={"tag " + x.split(" ").at(-1)}>{x}</span>;
function App() {
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("");
  const staff = new URLSearchParams(location.search).get("login") === "staff";
  const signup = location.pathname === "/signup";
  const [user, U] = useState(),
    [data, D] = useState(),
    [page, P] = useState("Overview"),
    [msg, M] = useState(""),
    [busy, B] = useState(false),
    [vault, V] = useState(),
    [dialog, F] = useState(),
    [login, L] = useState();
  const [loadError, setLoadError] = useState("");
  const [selected, selectRun] = useState(null);
  const load = async () => {
    const overview = await api("ops/overview", {});
    D(overview);
    setLoadError("");
  };
  function navigate(title) {
    window.scrollTo(0,0);
    selectRun(null);
    P(title);
    V(null);
    M("");
    setMenu(false);
    setSearch("");
    setFilter("");
  }
  useEffect(() => {
    function key(e) {
      if (e.key === "Escape") {
        setMenu(false);
        if (!busy) { F(null); selectRun(null); }
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy]);
  useEffect(() => {
    api("auth/me")
      .then((r) => U(r.user))
      .catch(() => U(null));
  }, []);
  useEffect(() => {
    if (!user) return;
    const poll = () =>
      load().catch((e) => {
        if (e.status === 401) location.reload();
        else setLoadError(e.message);
      });
    poll();
    const t = setInterval(()=>{if(!document.hidden)poll()},user.role==="viewer"?120000:user.role==="operator"?2000:12000);
    return () => clearInterval(t);
  }, [user]);
  useEffect(() => {
    if (!vault) return;
    const t = setTimeout(() => V(null), 60000);
    return () => clearTimeout(t);
  }, [vault]);
  async function act(fn) {
    if (busy) return;
    M("");
    B(true);
    try {
      await fn();
    } catch (e) {
      M(e.message);
    } finally {
      B(false);
    }
  }
  function signIn(e) {
    e.preventDefault();
    const values = Object.fromEntries(new FormData(e.target));
    act(async () => {
      if (signup) {
        if (values.password !== values.confirm)
          throw Error("Passwords do not match.");
        await api("auth/signup", {
          email: values.email,
          password: values.password,
        });
        e.target.reset();
        location.replace("/");
        return;
      }
      const r = await api("auth/login", {
        ...login,
        ...values,
      }).catch((error) => {
        if (!login && error.status === 401) {
          throw Error(
            "Check your email and password. After five failed attempts, wait 15 minutes.",
          );
        }
        throw error;
      });
      if (r.mfaRequired) return L(values);
      L(null);
      U(r.user);
    });
  }
  const otp = (
    <label>
      Fresh authenticator code
      <input
        type="password"
        inputMode="numeric"
        pattern="[0-9]{6}"
        name="otp"
        autoComplete="one-time-code"
        required
      />
    </label>
  );
  const brand = <Brand />;
  if (user === undefined)
    return <main className="loading">Checking session…</main>;
  if (!user)
    return (
      <AuthPage signup={signup} staff={staff} login={login} otp={otp}
        back={()=>L(null)} busy={busy} message={msg}
        clearMessage={()=>M("")} submit={signIn} />
    );
  const admin = user.role === "admin",
    sharedDemo = user.sharedDemo === true,
    recording = data?.recording === true,
    viewer = user.role === "viewer",
    review = user.role === "reviewer";
  function action(label, route, params = {}, style = "") {
    return (
      <button
        className={style}
        disabled={busy}
        onClick={() => {
          M("");
          F({ label, route, params });
        }}
      >
        {label}
      </button>
    );
  }
  function submit(e) {
    e.preventDefault();
    const d = Object.fromEntries(new FormData(e.target));
    if (d.delay !== undefined) d.delay = Number(d.delay);
    act(async () => {
      if (dialog.route.startsWith("factor/")) {
        const result = await api("auth/" + dialog.route, d);
        if (result.uri) {
          F({
            route: "factor/confirm",
            label: "Scan with your authenticator",
            uri: result.uri,
          });
        } else {
          F(null);
          U(null);
          D(null);
          V(null);
          P("Overview");
          M("Security settings updated. Sign in again.");
        }
        return;
      }
      const result = await api("ops/" + dialog.route, {
        ...dialog.params,
        ...d,
      });
      if (dialog.route === "vault") V(result);
      if (["rotate", "store", "delete"].includes(dialog.route)) V(null);
      F(null);
      if(recording && dialog.route==="run"){
        navigate("Runs");
        await load();
        selectRun(result.ref);
        return;
      }
      M(dialog.label + " completed" + (result.ref ? " · " + result.ref : ""));
      await load();
    });
  }
  const route = dialog?.route;
  const runs = data?.runs || [],
    bots = data?.bots || [],
    events = (page === "Alerts" ? data?.incidents : data?.events) || [];
  const counts = data?.counts || {};
  const liveRun = recording && runs.find(r=>["active","queued"].includes(r.status));
  function runControl() {
    if(liveRun) return <button onClick={()=>inspect(liveRun)}>Watch run <ArrowRight size={16}/></button>;
    return data.paused ? <span className="tag paused">Execution paused</span> : action("Run now","run");
  }
  const currentRun = runs.find(r=>r._id===selected);
  const nameOf = (r) =>
    bots.find((b) => b._id === r.bot)?.name || "Unavailable automation";
  function inspect(run){
    M("");
    selectRun(run._id);
    window.scrollTo(0,0);
  }
  const filteredRuns = runs.filter(
    (r) =>
      (!filter || r.status === filter) &&
      (nameOf(r)+" "+r._id).toLowerCase().includes(search.trim().toLowerCase()),
  );
  const runTable = (list, summary = false) => {
    const full = !summary && !viewer;
    const canCancel = full && !review;
    return (
      <Table runList key={search+"|"+filter}
        empty={runs.length ? "No matching runs" : "No runs yet"}
        detail={
          runs.length
            ? "Try another name or status."
            : "Execution history will appear here after the first run."
        }
        heads={[
          "Automation",
          viewer?"Requested":"Due",
          "Duration",
          "Status",
          ...(full ? ["Run ID"] : []),
          ...(canCancel ? ["Actions"] : []),
        ]}
        rows={list.map((r) => [
          <button className="link" onClick={()=>inspect(r)}>{nameOf(r)} <code>v{r.version}</code></button>,
          date(viewer?r.created:r.due),
          seconds(duration(r)),
          badge(r.status),
          ...(full ? [<code>{r._id}</code>] : []),
          ...(canCancel
            ? [
                (admin || user.id === r.actor) &&
                  ["queued", "scheduled", "active"].includes(r.status) &&
                  action("Cancel", "cancel", { id: r._id }, "ghost"),
              ]
            : []),
        ])}
      />
    );
  };
  return (
    <div className="shell">
      <div className="mobileBar">
        {brand}
        <button
          aria-label="Open navigation"
          aria-expanded={menu}
          onClick={() => setMenu(true)}
        >
          <Menu size={20} />
        </button>
      </div>
      {menu && <div className="scrim" onClick={() => setMenu(false)} />}
      <aside className={menu ? "open" : ""}>
        <div className="sideTop">
          {brand}
          <button
            className="close"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <X size={19} />
          </button>
        </div>
        {!sharedDemo && (
          <div className="workspace">
            <Workflow size={17} />
            <div>
              <b>{recording?"Live runs":viewer?"Run history":user.tenantId}</b>
              <span>{viewer ? "Read-only workspace" : "Workspace"}</span>
            </div>
          </div>
        )}
        <nav aria-label="Workspace navigation">
          {Object.entries(views).map(([title, Icon]) =>
            (title === "Help" && !viewer) ||
            (title === "Access" && (sharedDemo || recording)) ||
            (title === "Vault" && !admin) ||
            (["Audit", "Alerts"].includes(title) &&
              !admin &&
              !review) ? null : (
              <button
                key={title}
                className={page === title ? "selected" : ""}
                aria-current={page === title ? "page" : undefined}
                onClick={() => navigate(title)}
              >
                <Icon size={18} />
                {title}
              </button>
            ),
          )}
        </nav>
        <footer>
          <div className="identity">
            <b>{user.email[0].toUpperCase()}</b>
            <div>
              <span title={user.email}>{user.email}</span>
              <p>{user.role}</p>
            </div>
          </div>
          <button
            onClick={() =>
              act(async () => {
                await api("auth/logout", {});
                location.reload();
              })
            }
          >
            <LogOut size={16} />
            Sign out
          </button>
        </footer>
      </aside>
      <main>
        <header className="topbar">
          <div className="crumb">
            <span>Workspace</span>
            <ChevronRight size={14} />
            {selected?"Run details":page}
          </div>
          {data && (
            <div className="row">
              {viewer ? <span className="readMode"><LockKeyhole size={14}/> Read-only access</span> : badge(data.paused ? "Execution paused" : "Execution enabled")}
              {admin &&
                (data.paused
                  ? action("Resume", "resume")
                  : action("Emergency stop", "stop", {}, "danger"))}
            </div>
          )}
        </header>
        <div className="content">
          <h1>{selected?"Run details":page}</h1>
          {!dialog && <p role="status">{busy ? "Working…" : msg}</p>}
          {loadError && <p role="alert">{loadError} <button className="ghost" onClick={()=>act(load)}>Retry</button></p>}
          {!data ? (
            !loadError && <p role="status">Loading workspace…</p>
          ) : selected ? (
            currentRun ? <Details run={currentRun} bot={bots.find(b=>b._id===currentRun.bot)}
              sample={data.sample} recording={recording} badge={badge} close={()=>selectRun(null)} origin={page}/> :
              <p>This run is no longer in recent history. <button onClick={()=>navigate("Runs")}>View runs</button></p>
          ) : (
            <>
              {viewer && page === "Help" && <Help sample={data.sample ? data : null} inspect={inspect}/>}
              {page === "Overview" && (
                <>
                  {recording && <section className="panel recording">
                    <div><h2><Workflow size={19}/> Portal status check</h2>
                      <p>Run an isolated browser against a local test portal. The credentials and approval are synthetic.</p>
                    </div>
                    {runControl()}
                  </section>}
                  <Overview runs={runs} bots={bots} sample={data.sample} inspect={inspect}>
                    <section className="panel queue">
                      <header>
                        <h2>Workspace activity</h2>
                      </header>
                      {[
                        [
                          "Approved versions",
                          bots.filter((b) => b.status === "approved").length,
                          "Automations",
                          CheckCircle2,
                        ],
                        [
                          "Pending review",
                          viewer
                            ? null
                            : bots.filter((b) => b.status === "pending").length,
                          "Automations",
                          Clock,
                        ],
                        [
                          "Scheduled runs",
                          viewer?null:counts.scheduled || 0,
                          "Runs",
                          CalendarClock,
                        ],
                        ["Queued runs", viewer?null:counts.queued || 0, "Runs", History],
                        ["Successful runs",viewer?counts.success||0:null,"Runs",CheckCircle2],
                        ["Cancelled runs",viewer?counts.cancelled||0:null,"Runs",Clock],
                        ["Security alerts", data.alerts, "Alerts", Bell],
                      ].map(
                        ([text, n, to, Icon]) =>
                          n != null && (
                            <button
                              key={text}
                              onClick={() => {
                                navigate(to);
                                if (to === "Runs")
                                  setFilter(
                                    text==="Successful runs"?"success":text==="Cancelled runs"?"cancelled":text === "Queued runs"
                                      ? "queued"
                                      : "scheduled",
                                  );
                                else if (to === "Automations")
                                  setFilter(
                                    text === "Pending review"
                                      ? "pending"
                                      : "approved",
                                  );
                              }}
                            >
                              <Icon size={16} />
                              {text}
                              <b>{n}</b>
                              <ChevronRight size={15} />
                            </button>
                          ),
                      )}
                    </section>
                  </Overview>
                    <section className="panel executions">
                      <header>
                        <h2>Recent executions</h2>
                        <button
                          className="link"
                          onClick={() => navigate("Runs")}
                        >
                          View all <ArrowRight size={15} />
                        </button>
                      </header>
                      {runTable(runs.slice(0, 6), true)}
                    </section>

                </>
              )}
              {page === "Vault" && (
                <>
                  <div className="row">
                    {action("View metadata", "vault")}
                    {action("Store credential", "store")}
                  </div>
                  <p>
                    Use synthetic credentials only. Metadata closes after one
                    minute. Copy the record ID for scheduling.
                  </p>
                  {vault && (
                    <Table
                      heads={["Name", "Credential ID", "Updated", "Actions"]}
                      rows={vault.map((c) => [
                        c.name,
                        c._id,
                        date(c.updatedAt),
                        <div className="row">
                          {action("Rotate", "rotate", { id: c._id })}
                          {action("Delete", "delete", { id: c._id }, "danger")}
                        </div>,
                      ])}
                    />
                  )}
                </>
              )}
              {page === "Automations" && (
                <>
                  <div className="row">
                    <select
                      className="filter"
                      aria-label="Version status"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="">All versions</option>
                      {["pending", "approved", "rejected"]
                        .filter((x) => !viewer || x === "approved")
                        .map((x) => (
                          <option key={x}>{x}</option>
                        ))}
                    </select>
                    {!recording && !review && !viewer && action("New version", "draft")}
                  </div>
                  <p>{recording?"This preset uses a signed sample approval and a disposable browser. No portal password is required from you.":viewer?"The bot signs in to a local test portal and verifies that its status is Ready.":"Target · Local test portal / 127.0.0.1:8765"}</p>
                  <Table
                    heads={
                      viewer
                        ? ["Name", "Action", "State"]
                        : ["Name", "Action", "Author", "State", "Controls"]
                    }
                    empty="No versions to display"
                    rows={bots
                      .filter((b) => !filter || b.status === filter)
                      .map((b) =>
                        viewer
                          ? [
                              b.name + " v" + b.version,
                              b.action==="check-status"?"Sign in and check status":"Sign in",
                              badge(b.status),
                            ]
                          : [
                              b.name + " v" + b.version,
                              recording ? "Sign in and check status" : b.action,
                              b.creator,
                              badge(b.status),
                              <div className="row">
                                {review && b.status === "pending" && (
                                  <>
                                    {action("Approve", "review", {
                                      id: b._id,
                                      approve: true,
                                    })}
                                    {action(
                                      "Reject",
                                      "review",
                                      { id: b._id, approve: false },
                                      "danger",
                                    )}
                                  </>
                                )}
                                {!review &&
                                  !viewer &&
                                  b.status === "approved" && (recording ? runControl() :
                                    <>
                                      {action("Run or schedule", "run", {
                                        id: b._id,
                                      })}
                                      {action(
                                        "Rollback draft",
                                        "rollback",
                                        { id: b._id },
                                        "ghost",
                                      )}
                                    </>
                                  )}
                              </div>,
                            ],
                      )}
                  />
                </>
              )}
              {page === "Runs" && (
                <>
                  <div className="row tools">
                    <label className="search">
                      <Search size={16} />
                      <input
                        type="search"
                        aria-label="Find automation"
                        value={search}
                        placeholder="Search by automation or run ID"
                        onChange={(e) => setSearch(e.target.value)}
                      />
                    </label>
                    <select
                      className="filter"
                      value={filter}
                      aria-label="Run status"
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      {[
                        "active",
                        "queued",
                        "scheduled",
                        "success",
                        "failed",
                        "cancelled",
                      ].filter(s=>!viewer||counts[s]).map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </div>
                  <p>
                    {viewer?"Sample data · ":""}Showing {filteredRuns.length} of the latest {runs.length}{" "}
                    runs.
                  </p>
                  {runTable(filteredRuns)}
                </>
              )}
              {["Audit", "Alerts"].includes(page) && (
                <Table
                  heads={["Time", "Event", "Actor", "Record"]}
                  rows={events
                    .filter((e) => page === "Audit" || e.alert)
                    .map((e) => [
                      date(e.createdAt),
                      e.event,
                      e.actor,
                      e.subject || "—",
                    ])}
                />
              )}
              {!sharedDemo && page === "Access" && (
                <>
                  <article>
                    <h2>Two-step verification</h2>
                    <p>
                      {user.mfaEnabled
                        ? "Enabled for your account"
                        : "Off for your account"}
                    </p>
                    {user.mfaEnabled
                      ? action(
                          "Disable authenticator",
                          "factor/disable",
                          {},
                          "danger",
                        )
                      : action("Set up authenticator", "factor/start")}
                  </article>
                  {!viewer && (
                    <>
                      <h2>
                        <Clock size={18} />
                        My active sessions
                      </h2>
                      <Table
                        heads={["Session", "Remaining"]}
                        rows={data.sessions.map((s) => [
                          s.current ? "Current" : "Other",
                          Math.ceil(s.ttl / 60) + " min",
                        ])}
                      />
                    </>
                  )}
                  {admin && (
                    <Table
                      heads={["Member", "Role", "MFA", "Access", "Sessions"]}
                      rows={data.users.map((u) => [
                        u.email,
                        u.role,
                        u.mfaEnabled ? "Enabled" : "Off",
                        u.role !== "admin"
                          ? action(
                              u.isActive ? "Disable" : "Enable",
                              "access",
                              {
                                id: u._id,
                                active: !u.isActive,
                              },
                            )
                          : "Protected",
                        action(
                          u._id === user.id ? "Revoke others" : "Revoke all",
                          "revoke",
                          { id: u._id },
                        ),
                      ])}
                    />
                  )}
                </>
              )}
            </>
          )}
        </div>
        {dialog && (
          <div className="back">
            <article role="dialog" aria-modal="true">
              <h2>{dialog.label}</h2>
              <form key={route} onSubmit={submit}>
                {["factor/start", "factor/disable"].includes(route) && (
                  <label>
                    Current password
                    <input
                      type="password"
                      name="password"
                      autoComplete="current-password"
                      required
                    />
                  </label>
                )}
                {route === "factor/confirm" && (
                  <>
                    <QRCodeSVG
                      value={dialog.uri}
                      size={192}
                      marginSize={4}
                      title="Private authenticator setup code"
                    />
                    <p>
                      Scan privately within five minutes. Enter the new code to
                      finish. This will sign you out on every device.
                    </p>
                  </>
                )}
                {route === "factor/disable" && (
                  <p>Confirm with a fresh code. All sessions will end.</p>
                )}
                {["store", "draft"].includes(route) && (
                  <label>
                    Name
                    <input name="name" required maxLength="60" />
                  </label>
                )}
                {route === "draft" && (
                  <label>
                    Use the same name to create a revision
                    <select name="action">
                      <option value="login">Submit local login</option>
                      <option value="check-status">
                        Login and check status
                      </option>
                    </select>
                  </label>
                )}
                {["store", "rotate"].includes(route) && (
                  <>
                    <label>
                      Synthetic username
                      <input name="username" required autoComplete="off" />
                    </label>
                    <label>
                      Synthetic password
                      <input
                        type="password"
                        name="password"
                        required
                        autoComplete="new-password"
                      />
                    </label>
                  </>
                )}
                {route === "run" && recording && <p>Start the portal status check? A disposable browser will sign in to the local test portal and check for a Ready response.</p>}
                {route === "run" && !recording && (
                  <>
                    <label>
                      Credential ID
                      <input name="credential" required />
                    </label>
                    <label>
                      Delay in minutes · 0 runs now
                      <input
                        type="number"
                        name="delay"
                        defaultValue="0"
                        min="0"
                        max="1440"
                        required
                      />
                    </label>
                  </>
                )}
                {route === "stop" && (
                  <p>Stop active and queued runs for all tenants?</p>
                )}
                {(route === "factor/confirm" ||
                  (user.mfaEnabled &&
                    ![
                      "stop",
                      "draft",
                      "rollback",
                      "cancel",
                      "factor/start",
                    ].includes(route))) &&
                  otp}
                <p role="alert">{msg}</p>
                <div className="row">
                  <button disabled={busy}>Confirm</button>
                  <button
                    type="button"
                    className="ghost"
                    onClick={() => {
                      F(null);
                      M("");
                    }}
                  >
                    Close
                  </button>
                </div>
              </form>
            </article>
          </div>
        )}
      </main>
    </div>
  );
}
const path = location.pathname.replace(/\/index\.html$/, "/");
createRoot(document.getElementById("root")).render(
  path === "/help/" ? <PublicPage /> : <App />
);
