/* ============================================================
   VentureGo — Auth: sign in / sign up / confirm-email /
   complete-profile. 100% live Supabase auth.
   ============================================================ */

const ROLE_OPTS = [
  ["founder", "Founder"], ["investor", "Angel investor"], ["mentor", "Mentor"],
  ["service_provider", "Service provider"], ["member", "Member"],
];
const ACTIVITY_HINT = {
  founder: "e.g. CEO & Co-founder", investor: "e.g. Angel investor",
  mentor: "e.g. Startup coach", service_provider: "e.g. Startup attorney", member: "e.g. CS student",
};

/* role-specific fields, shared by signup + profile completion */
function RoleFields({ role, v, set }) {
  const REF = window.REF;
  if (role === "founder") return (
    <div>
      <label className="label">Skills <span style={{ color: "var(--ink-3)", fontWeight: 500 }}>(comma-separated)</span></label>
      <input className="field" value={v.skills} onChange={(e) => set("skills", e.target.value)} placeholder="Python, ML, Product" />
    </div>
  );
  if (role === "investor") return (
    <>
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}>
          <label className="label">Invest focus</label>
          <select className="field" value={v.invest_focus} onChange={(e) => set("invest_focus", e.target.value)}>
            <option value="">Select…</option>{REF.INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label className="label">Stage focus</label>
          <select className="field" value={v.stage_focus} onChange={(e) => set("stage_focus", e.target.value)}>
            <option value="">Any</option>{REF.STAGE_FOCUS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
      </div>
      <div>
        <label className="label">Typical check size (€)</label>
        <input className="field" type="number" value={v.check_size} onChange={(e) => set("check_size", e.target.value)} placeholder="50000" />
      </div>
    </>
  );
  if (role === "mentor") return (
    <div>
      <label className="label">Area of expertise</label>
      <select className="field" value={v.expertise} onChange={(e) => set("expertise", e.target.value)}>
        <option value="">Select…</option>{REF.EXPERTISE.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
    </div>
  );
  if (role === "service_provider") return (
    <div style={{ display: "flex", gap: 10 }}>
      <div style={{ flex: 1 }}>
        <label className="label">Service type</label>
        <select className="field" value={v.service_type} onChange={(e) => set("service_type", e.target.value)}>
          <option value="">Select…</option>{REF.SERVICE_TYPES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <div style={{ flex: 1 }}>
        <label className="label">Specialty</label>
        <input className="field" value={v.specialty} onChange={(e) => set("specialty", e.target.value)} placeholder="e.g. IP & incorporation" />
      </div>
    </div>
  );
  return null;
}

/* shared profile field set (name, role, activity, workplace, role-specific) */
function ProfileFields({ v, set }) {
  return (
    <>
      <div>
        <label className="label">Full name</label>
        <input className="field" value={v.name} onChange={(e) => set("name", e.target.value)} placeholder="Lena Bauer" />
      </div>
      <div>
        <label className="label">I am a…</label>
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
          {ROLE_OPTS.map(([val, l]) => (
            <button type="button" key={val} onClick={() => set("role_type", val)} className="btn btn-sm" style={{ background: v.role_type === val ? "var(--accent-soft)" : "var(--surface)", color: v.role_type === val ? "var(--accent-ink)" : "var(--ink-2)", border: `1px solid ${v.role_type === val ? "var(--accent)" : "var(--border-strong)"}` }}>{l}</button>
          ))}
        </div>
      </div>
      <div style={{ display: "flex", gap: 10 }}>
        <div style={{ flex: 1 }}>
          <label className="label">Role / title</label>
          <input className="field" value={v.activity} onChange={(e) => set("activity", e.target.value)} placeholder={ACTIVITY_HINT[v.role_type]} />
        </div>
        <div style={{ flex: 1 }}>
          <label className="label">Workplace</label>
          <input className="field" value={v.workplace} onChange={(e) => set("workplace", e.target.value)} placeholder="e.g. Helix Robotics" />
        </div>
      </div>
      <RoleFields role={v.role_type} v={v} set={set} />
      <div>
        <label className="label">LinkedIn <span style={{ color: "var(--ink-3)", fontWeight: 500 }}>(optional)</span></label>
        <input className="field" value={v.linkedin_url} onChange={(e) => set("linkedin_url", e.target.value)} placeholder="https://linkedin.com/in/…" />
      </div>
    </>
  );
}

const emptyProfile = () => ({ name: "", role_type: "founder", activity: "", workplace: "", skills: "", invest_focus: "", stage_focus: "", check_size: "", expertise: "", service_type: "", specialty: "", linkedin_url: "" });

function buildPayload(v, email) {
  return {
    email, name: v.name.trim() || "New Member", role_type: v.role_type,
    activity: v.activity.trim(), workplace: v.workplace.trim(), linkedin_url: v.linkedin_url.trim(),
    skills: (v.skills || "").split(",").map((s) => s.trim()).filter(Boolean),
    invest_focus: v.invest_focus || null, stage_focus: v.stage_focus || null,
    check_size: v.check_size ? Number(v.check_size) : null,
    expertise: v.expertise || null, service_type: v.service_type || null, specialty: v.specialty.trim() || null,
  };
}

/* ============================================================ */
function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [prof, setProf] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sentTo, setSentTo] = useState(null); // confirm-email state
  const setP = (k, val) => setProf((p) => ({ ...p, [k]: val }));

  async function submit(e) {
    e && e.preventDefault();
    if (!email.trim() || !password) { setErr("Email and password are required."); return; }
    setBusy(true); setErr("");
    let res;
    if (mode === "signin") {
      res = await window.DB.signIn(email.trim(), password);
    } else {
      res = await window.DB.signUp({ email: email.trim(), password, ...buildPayload(prof, email.trim()) });
    }
    setBusy(false);
    if (res.error) { setErr(res.error); return; }
    if (res.needsConfirm) { setSentTo(res.email); return; }
    onAuthed();
  }

  if (sentTo) return <ConfirmEmail email={sentTo} onBack={() => { setSentTo(null); setMode("signin"); }} />;

  return (
    <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1.05fr 1fr", background: "var(--paper)" }}>
      <BrandPanel />
      <div className="scroll" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: "40px" }}>
        <div style={{ width: 400, maxWidth: "100%" }}>
          <div style={{ display: "inline-flex", background: "var(--surface-2)", borderRadius: 99, padding: 4, marginBottom: 26, border: "1px solid var(--border)" }}>
            {[["signin", "Sign in"], ["signup", "Create account"]].map(([m, l]) => (
              <button key={m} onClick={() => { setMode(m); setErr(""); }} className="btn btn-sm" style={{ background: mode === m ? "var(--surface)" : "transparent", color: mode === m ? "var(--ink)" : "var(--ink-3)", boxShadow: mode === m ? "var(--shadow-sm)" : "none", borderRadius: 99 }}>{l}</button>
            ))}
          </div>

          <h2 style={{ fontSize: 26, marginBottom: 6 }}>{mode === "signin" ? "Welcome back" : "Join VentureGo"}</h2>
          <p style={{ color: "var(--ink-3)", fontSize: 14.5, marginBottom: 22 }}>{mode === "signin" ? "Sign in to explore the map." : "Create your profile and appear on the map."}</p>

          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <label className="label">Email</label>
              <input className="field" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@startup.com" autoComplete="email" />
            </div>
            <div>
              <label className="label">Password</label>
              <input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" autoComplete={mode === "signin" ? "current-password" : "new-password"} />
              {mode === "signup" && <div style={{ fontSize: 12, color: "var(--ink-3)", marginTop: 5 }}>At least 6 characters.</div>}
            </div>

            {mode === "signup" && (
              <>
                <hr className="divider" style={{ margin: "4px 0" }} />
                <ProfileFields v={prof} set={setP} />
              </>
            )}

            {err && <div style={{ background: "color-mix(in oklch, var(--t-mentor) 12%, white)", color: "color-mix(in oklch, var(--t-mentor) 70%, black)", padding: "9px 12px", borderRadius: 9, fontSize: 13, fontWeight: 600 }}>{err}</div>}

            <button className="btn btn-primary" disabled={busy} style={{ justifyContent: "center", padding: "12px", marginTop: 4 }}>
              {busy ? <Spinner size={17} /> : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>

          <p style={{ fontSize: 13, color: "var(--ink-3)", marginTop: 18, textAlign: "center" }}>
            {mode === "signin" ? "New here? " : "Already have an account? "}
            <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setErr(""); }} style={{ background: "none", border: "none", color: "var(--accent-ink)", fontWeight: 700, cursor: "pointer", padding: 0 }}>
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
}

/* confirm-email interstitial */
function ConfirmEmail({ email, onBack }) {
  return (
    <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1.05fr 1fr", background: "var(--paper)" }}>
      <BrandPanel />
      <div className="scroll" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}>
        <div style={{ width: 400, maxWidth: "100%", textAlign: "center" }}>
          <div style={{ width: 60, height: 60, borderRadius: 18, background: "var(--accent-soft)", color: "var(--accent-ink)", display: "inline-flex", alignItems: "center", justifyContent: "center", marginBottom: 22 }}>
            <Icon name="send" size={26} />
          </div>
          <h2 style={{ fontSize: 25, marginBottom: 10 }}>Confirm your email</h2>
          <p style={{ color: "var(--ink-2)", fontSize: 15, lineHeight: 1.55 }}>
            We sent a confirmation link to <b style={{ color: "var(--ink)" }}>{email}</b>. Click it to verify your address, then come back and sign in — your profile is saved and will finish setting up automatically.
          </p>
          <div className="card" style={{ marginTop: 22, padding: "14px 16px", background: "var(--surface-2)", boxShadow: "none", textAlign: "left", display: "flex", gap: 11, alignItems: "flex-start" }}>
            <Icon name="check" size={17} style={{ color: "var(--accent)", marginTop: 2, flex: "0 0 auto" }} />
            <div style={{ fontSize: 13.5, color: "var(--ink-2)", lineHeight: 1.5 }}>Didn't get it? Check spam, or wait a minute — the confirmation email can take a moment to arrive.</div>
          </div>
          <button className="btn btn-primary" onClick={onBack} style={{ marginTop: 22, width: "100%", justifyContent: "center", padding: 12 }}>
            <Icon name="arrowLeft" size={16} />Back to sign in
          </button>
        </div>
      </div>
    </div>
  );
}

/* complete-profile screen (confirmed user who has no profile row + no stash) */
function CompleteProfile({ email, onDone }) {
  const [prof, setProf] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const setP = (k, val) => setProf((p) => ({ ...p, [k]: val }));
  async function submit(e) {
    e && e.preventDefault();
    if (!prof.name.trim()) { setErr("Please enter your name."); return; }
    setBusy(true); setErr("");
    const res = await window.DB.insertProfile(buildPayload(prof, email));
    setBusy(false);
    if (res.error) { setErr(res.error); return; }
    onDone();
  }
  return (
    <div style={{ height: "100%", display: "grid", gridTemplateColumns: "1.05fr 1fr", background: "var(--paper)" }}>
      <BrandPanel />
      <div className="scroll" style={{ display: "flex", alignItems: "center", justifyContent: "center", padding: 40 }}>
        <div style={{ width: 400, maxWidth: "100%" }}>
          <div className="eyebrow" style={{ marginBottom: 8 }}>One last step</div>
          <h2 style={{ fontSize: 26, marginBottom: 6 }}>Complete your profile</h2>
          <p style={{ color: "var(--ink-3)", fontSize: 14.5, marginBottom: 22 }}>Signed in as {email}. Tell people who you are.</p>
          <form onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <ProfileFields v={prof} set={setP} />
            {err && <div style={{ background: "color-mix(in oklch, var(--t-mentor) 12%, white)", color: "color-mix(in oklch, var(--t-mentor) 70%, black)", padding: "9px 12px", borderRadius: 9, fontSize: 13, fontWeight: 600 }}>{err}</div>}
            <button className="btn btn-primary" disabled={busy} style={{ justifyContent: "center", padding: 12, marginTop: 4 }}>{busy ? <Spinner size={17} /> : "Save profile & continue"}</button>
          </form>
        </div>
      </div>
    </div>
  );
}

function BrandPanel() {
  return (
    <div style={{ position: "relative", overflow: "hidden", background: "linear-gradient(155deg, var(--accent-deep), color-mix(in oklch, var(--accent) 80%, black))", color: "var(--on-accent)", padding: "56px 64px", display: "flex", flexDirection: "column", justifyContent: "space-between" }}>
      <BrandMark />
      <div style={{ position: "relative", zIndex: 2 }}>
        <div className="eyebrow" style={{ color: "color-mix(in oklch, var(--on-accent) 75%, transparent)" }}>Munich startup ecosystem</div>
        <h1 style={{ fontSize: 50, lineHeight: 1.02, marginTop: 14, letterSpacing: "-0.03em", maxWidth: "12ch" }}>Find your people on the map.</h1>
        <p style={{ marginTop: 20, fontSize: 17, lineHeight: 1.5, maxWidth: "40ch", color: "color-mix(in oklch, var(--on-accent) 88%, transparent)" }}>
          Founders, investors, mentors and the orgs that back them — see who's near you, what they're looking for, and reach out.
        </p>
        <div style={{ display: "flex", gap: 28, marginTop: 40 }}>
          {[["Map-first", "discovery"], ["Real-time", "listings"], ["Munich", "& growing"]].map(([n, l]) => (
            <div key={l}>
              <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: "-0.03em" }}>{n}</div>
              <div className="mono" style={{ fontSize: 11, opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.1em", marginTop: 2 }}>{l}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="mono" style={{ fontSize: 11.5, opacity: 0.7, position: "relative", zIndex: 2 }}>48.137° N · 11.575° E · München</div>
      <DecoPins />
    </div>
  );
}

function BrandMark({ dark }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, position: "relative", zIndex: 2 }}>
      <div style={{ width: 34, height: 34, borderRadius: 10, background: dark ? "var(--accent)" : "var(--on-accent)", display: "flex", alignItems: "center", justifyContent: "center", color: dark ? "var(--on-accent)" : "var(--accent-deep)" }}>
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICON_PATHS.pinIcon }} />
      </div>
      <span style={{ fontSize: 19, fontWeight: 800, letterSpacing: "-0.03em", color: dark ? "var(--ink)" : "var(--on-accent)" }}>VentureGo</span>
    </div>
  );
}

function DecoPins() {
  const pins = [[18, 28], [62, 18], [78, 52], [34, 64], [54, 78], [86, 32]];
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 1, opacity: 0.16, pointerEvents: "none" }}>
      <svg width="100%" height="100%" style={{ position: "absolute" }}>
        <defs><pattern id="g" width="46" height="46" patternUnits="userSpaceOnUse"><path d="M46 0H0V46" fill="none" stroke="white" strokeWidth="1" /></pattern></defs>
        <rect width="100%" height="100%" fill="url(#g)" />
      </svg>
      {pins.map(([l, t], i) => (
        <div key={i} style={{ position: "absolute", left: l + "%", top: t + "%", width: 22, height: 26 }}>
          <svg viewBox="0 0 30 34" style={{ filter: "drop-shadow(0 3px 4px rgba(0,0,0,.3))" }}><path d="M15 1.5C8.4 1.5 3 6.7 3 13.1 3 21 15 32.5 15 32.5S27 21 27 13.1C27 6.7 21.6 1.5 15 1.5Z" fill="white" /></svg>
        </div>
      ))}
    </div>
  );
}

Object.assign(window, { AuthScreen, CompleteProfile, BrandMark });
