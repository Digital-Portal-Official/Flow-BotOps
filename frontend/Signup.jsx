import React, { useState } from "react";
import { ArrowRight, CheckCircle2, CircleAlert, Clock, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Workflow } from "lucide-react";
import { Brand } from "./Identity";
import "./signup.css";

function PasswordField({ confirm = false, current = false, hint, invalid, valid }) {
  const [visible, setVisible] = useState(false);
  const name = confirm ? "confirm" : "password";
  const title = confirm ? "Confirm password" : "Password";
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="entry">
      <label htmlFor={name}>{title}</label>
      <div className="field">
        <LockKeyhole size={17} aria-hidden="true" />
        <input id={name} name={name} type={visible ? "text" : "password"}
          placeholder={confirm ? "Re-enter your password" : current ? "Enter your password" : "Create a password"}
          minLength={current ? 1 : 8} maxLength={128} autoComplete={current ? "current-password" : "new-password"} required
          aria-describedby={name+"-hint"} aria-invalid={invalid} />
        <button className="reveal" type="button" onClick={()=>setVisible(!visible)}
          aria-label={(visible ? "Hide " : "Show ") + (confirm ? "confirmation password" : "password")}>
          <Icon size={18} aria-hidden="true" />
        </button>
      </div>
      <p id={name+"-hint"} aria-live="polite" className={invalid ? "invalid" : valid ? "valid" : ""}>
        {valid && <CheckCircle2 size={14} aria-hidden="true" />}
        {invalid && <CircleAlert size={14} aria-hidden="true" />}
        {hint}
      </p>
    </div>
  );
}

export default function AuthPage({ signup, staff, login, otp, back, busy, message, clearMessage, submit }) {
  const [state, setState] = useState({});
  const [touched, setTouched] = useState({});
  function check(form) {
    const {email, password, confirm} = form.elements;
    const result = {
      email: email.validity.valid && email.value.split("@")[1]?.includes("."),
      password: password.value.length >= 8 && password.value.length <= 128,
      confirm: !!confirm.value && confirm.value === password.value,
      typed: !!confirm.value
    };
    setState(result);
    return result;
  }
  function onSubmit(event) {
    event.preventDefault();
    if (!signup) return submit(event);
    const form = event.currentTarget;
    const result = check(form);
    const first = ["email","password","confirm"].find(key=>!result[key]);
    if (first) {
      setTouched({email:true,password:true,confirm:true});
      form.elements[first].focus();
      return;
    }
    submit(event);
  }
  const emailError = touched.email && !state.email;
  const passwordError = touched.password && !state.password;
  const mismatch = touched.confirm && !state.confirm;
  return (
    <main className="login registration">
      <div className="signupSheet">
        <header>
          <Brand />
          <nav className="infoLinks" aria-label="Help navigation">
            <a href="/help/">Help</a>
          </nav>
          {staff && !signup && <span className="authFoot"><LockKeyhole size={14}/> Staff workspace</span>}
        </header>
        <div className="signupBody">
          <article>
            <h1>{login ? "Verify identity" : signup ? "Create your account" : "Sign in"}</h1>
            <p>{login ? "Enter the code for "+login.email+"." : signup ?
              "View recorded automations with read-only access." : "Welcome back to Flow BotOps."}</p>
            <form key={!!login} onSubmit={onSubmit} noValidate={signup} aria-busy={busy}
              onInput={e=>{
                if (signup) check(e.currentTarget);
                if (message) clearMessage();
              }}
              onBlur={e=>{
                if (!signup || e.target.tagName !== "INPUT") return;
                const name = e.target.name;
                check(e.currentTarget);
                setTouched(prev=>({...prev,[name]:true}));
              }}>
              {login ? <div className="entry">{otp}</div> : (
                <>
                  {staff && !signup && (
                    <div className="entry">
                      <label htmlFor="tenantId">Tenant</label>
                      <input id="tenantId" name="tenantId" defaultValue="demo" required />
                    </div>
                  )}
                  <div className="entry">
                    <label htmlFor="email">Email address</label>
                    <div className="field">
                      <Mail size={17} aria-hidden="true" />
                      <input id="email" name="email" type="email" autoComplete="username"
                        placeholder="name@company.com" maxLength={254} required
                        aria-invalid={!!emailError} aria-describedby="email-hint" />
                    </div>
                    <p id="email-hint" aria-live="polite" className="invalid">
                      {emailError && "Enter a valid email address."}
                    </p>
                  </div>
                  <PasswordField current={!signup} invalid={!!passwordError}
                    hint={passwordError ? "Enter at least 8 characters." : ""} />
                  {signup && <PasswordField confirm invalid={!!mismatch} valid={state.confirm}
                    hint={state.confirm ? "Passwords match" : mismatch ?
                      (state.typed ? "Passwords do not match." : "Confirm your password.") : ""} />}
                </>
              )}
              <button className="primary" disabled={busy}>
                {busy ? (signup ? "Creating account…" : "Please wait…") : signup ? "Sign up" : "Continue"}
                <ArrowRight size={18} aria-hidden="true"/>
              </button>
              {login && <button type="button" className="ghost" onClick={back}>Back</button>}
              <p role="alert">{message}</p>
            </form>
            {!login && <p className="returning">
              {signup ? <>Already have an account? <a href="/">Sign in</a></> :
                <>New to Flow BotOps? <a href="/signup">Sign up</a></>}
            </p>}
          </article>
          <section className="sampleStory">
            <h2>Explore a sample run</h2>
            <p>Follow a portal check from review to result.</p>
            <ol>
              <li><ShieldCheck/><div><b>Approval</b><span>See which version passed review.</span></div></li>
              <li><Clock/><div><b>Execution</b><span>Follow the timeline from request to finish.</span></div></li>
              <li><Workflow/><div><b>Result</b><span>Compare successful and cancelled runs.</span></div></li>
            </ol>
          </section>
        </div>
        <svg className="signupWave" viewBox="0 0 540 132" aria-hidden="true" fill="none">
          <defs>
            <linearGradient id="ribbon">
              <stop stopColor="#2254ca" stopOpacity="0"/>
              <stop offset=".52" stopColor="#759ef9" stopOpacity=".55"/>
              <stop offset="1" stopColor="#2254ca" stopOpacity=".8"/>
            </linearGradient>
          </defs>
          {Array.from({length:34},(_,i)=>(
            <path key={i} stroke="url(#ribbon)" strokeWidth=".85"
              d={`M0 ${102+i*1.7} C160 ${-35+i*5}, 300 ${240-i*6}, 550 ${12+i*3}`}/>
          ))}
        </svg>
      </div>
    </main>
  );
}
