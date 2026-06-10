/* ============================================================
   VentureGo — app shell, navigation, tweaks
   ============================================================ */
const TWEAK_DEFAULTS = /*EDITMODE-BEGIN*/{
  "accent": "oklch(0.58 0.14 156)",
  "mapStyle": "light"
}/*EDITMODE-END*/;

const ACCENTS = ["oklch(0.58 0.14 156)", "oklch(0.56 0.14 256)", "oklch(0.62 0.15 28)", "oklch(0.56 0.15 300)", "oklch(0.66 0.13 70)"];

function applyAccent(v) {
  const r = document.documentElement.style;
  r.setProperty("--accent", v);
  r.setProperty("--accent-deep", `color-mix(in oklch, ${v}, black 16%)`);
  r.setProperty("--accent-soft", `color-mix(in oklch, ${v}, white 86%)`);
  r.setProperty("--accent-ink", `color-mix(in oklch, ${v}, black 34%)`);
  r.setProperty("--t-startup", v);
}

function App() {
  const [phase, setPhase] = useState("loading"); // loading | auth | needsProfile | app
  const [view, setView] = useState("map");
  const [entity, setEntity] = useState(null);
  const [t, setTweak] = useTweaks(TWEAK_DEFAULTS);

  useEffect(() => { applyAccent(t.accent); }, [t.accent]);

  // restore an existing Supabase session on load
  useEffect(() => {
    let live = true;
    window.DB.restoreSession().then((r) => {
      if (!live) return;
      if (!r.authed) setPhase("auth");
      else setPhase(r.needsProfile ? "needsProfile" : "app");
    });
    return () => { live = false; };
  }, []);

  const openEntity = useCallback((kind, id) => { setEntity({ kind, id }); window.scrollTo(0, 0); }, []);

  async function afterAuth() {
    setPhase(window.DB.state.profile ? "app" : "needsProfile");
  }

  if (phase === "loading") return <BootSplash />;
  if (phase === "auth") return (<><AuthScreen onAuthed={afterAuth} /><VGTweaks t={t} setTweak={setTweak} /></>);
  if (phase === "needsProfile") return (<><CompleteProfile email={window.DB.state.user?.email} onDone={() => setPhase("app")} /><VGTweaks t={t} setTweak={setTweak} /></>);

  const me = window.DB.state.profile;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", minHeight: 0 }}>
      <Header view={view} setView={(v) => { setView(v); setEntity(null); }} me={me} onSignOut={async () => { await window.DB.signOut(); setView("map"); setEntity(null); setPhase("auth"); }} />

      <div style={{ flex: 1, minHeight: 0 }}>
        {entity ? (
          <EntityPage kind={entity.kind} id={entity.id} onOpenEntity={openEntity} onBack={() => setEntity(null)} />
        ) : view === "map" ? (
          <MapView key={t.mapStyle} onOpenEntity={openEntity} mapStyle={t.mapStyle} />
        ) : view === "browse" ? (
          <BrowseView onOpenEntity={openEntity} />
        ) : view === "listings" ? (
          <ListingsView onOpenEntity={openEntity} />
        ) : view === "events" ? (
          <EventsView onOpenEntity={openEntity} />
        ) : (
          <ConnectionsView onOpenEntity={openEntity} />
        )}
      </div>

      <VGTweaks t={t} setTweak={setTweak} />
    </div>
  );
}

function BootSplash() {
  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16, background: "var(--paper)", color: "var(--ink-3)" }}>
      <div style={{ width: 40, height: 40, borderRadius: 12, background: "var(--accent)", color: "var(--on-accent)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: ICON_PATHS.pinIcon }} />
      </div>
      <Spinner size={20} />
    </div>
  );
}

function Header({ view, setView, me, onSignOut }) {
  const [menu, setMenu] = useState(false);
  const nav = [["map", "Map", "map"], ["browse", "Directory", "list"], ["listings", "Opportunities", "target"], ["events", "Events", "calendar"], ["connections", "Connections", "users"]];
  return (
    <header style={{ height: "var(--header-h)", flex: "0 0 auto", borderBottom: "1px solid var(--border)", background: "var(--surface)", display: "flex", alignItems: "center", padding: "0 18px", gap: 18, zIndex: 1000, position: "relative" }}>
      <BrandMark dark />
      <nav style={{ display: "flex", gap: 2, marginLeft: 8 }}>
        {nav.map(([v, label, icon]) => (
          <button key={v} onClick={() => setView(v)} className="btn btn-sm" style={{
            background: view === v ? "var(--accent-soft)" : "transparent",
            color: view === v ? "var(--accent-ink)" : "var(--ink-2)", fontWeight: 600,
          }}>
            <Icon name={icon} size={16} stroke={view === v ? 2.4 : 2} />{label}
          </button>
        ))}
      </nav>
      <div style={{ flex: 1 }} />
      <div style={{ position: "relative" }}>
        <button onClick={() => setMenu((m) => !m)} style={{ background: "none", border: "none", display: "flex", alignItems: "center", gap: 8, padding: 3, borderRadius: 99 }}>
          <Avatar name={me?.name || "You"} size={34} />
          <Icon name="chevronDown" size={15} style={{ color: "var(--ink-3)" }} />
        </button>
        {menu && (
          <>
            <div onClick={() => setMenu(false)} style={{ position: "fixed", inset: 0, zIndex: 10 }} />
            <div className="card fade-up" style={{ position: "absolute", right: 0, top: 46, width: 230, zIndex: 20, boxShadow: "var(--shadow-lg)", padding: 6 }}>
              <div style={{ padding: "10px 12px" }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{me?.name}</div>
                <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{me?.email}</div>
              </div>
              <button className="btn btn-ghost" onClick={() => { setMenu(false); setView("connections"); }} style={{ width: "100%", justifyContent: "flex-start" }}><Icon name="users" size={16} />My connections</button>
              <hr className="divider" style={{ margin: "5px 0" }} />
              <button className="btn btn-ghost" onClick={onSignOut} style={{ width: "100%", justifyContent: "flex-start", color: "var(--t-mentor)" }}><Icon name="logout" size={16} />Sign out</button>
            </div>
          </>
        )}
      </div>
    </header>
  );
}

function VGTweaks({ t, setTweak }) {
  return (
    <TweaksPanel>
      <TweakSection label="Brand accent" />
      <TweakColor label="Accent color" value={t.accent} options={ACCENTS} onChange={(v) => setTweak("accent", v)} />
      <TweakSection label="Map" />
      <TweakRadio label="Base map" value={t.mapStyle} options={["light", "voyager", "dark"]} onChange={(v) => setTweak("mapStyle", v)} />
    </TweaksPanel>
  );
}

Object.assign(window, { App, applyAccent });

const root = ReactDOM.createRoot(document.getElementById("root"));
root.render(<App />);
