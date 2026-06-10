/* ============================================================
   VentureGo — Listings feed, Events, Connections
   Reads are live (fall back to demo). Writes are optimistic and
   also attempt the real Supabase insert/update when permitted.
   ============================================================ */

function PageShell({ title, sub, action, children, wide }) {
  return (
    <div className="scroll" style={{ height: "100%", background: "var(--paper)" }}>
      <div style={{ maxWidth: wide ? 900 : 720, margin: "0 auto", padding: "30px 28px 90px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: 16, marginBottom: 24 }}>
          <div>
            <h1 style={{ fontSize: 30, letterSpacing: "-0.03em" }}>{title}</h1>
            {sub && <p style={{ color: "var(--ink-3)", fontSize: 15, marginTop: 6 }}>{sub}</p>}
          </div>
          {action}
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------------- LISTINGS ---------------- */
function ListingsView({ onOpenEntity }) {
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState("");
  const [composing, setComposing] = useState(false);
  const load = useCallback(() => window.DB.getListings().then((d) => setItems(d.slice().reverse())), []);
  useEffect(() => { load(); }, [load]);

  const shown = (items || []).filter((l) => !filter || l.target_type === filter);
  return (
    <PageShell title="Opportunities" sub="Open asks from people and organizations across Munich."
      action={<button className="btn btn-primary" onClick={() => setComposing(true)}><Icon name="plus" size={16} />Post a listing</button>}>
      <div style={{ display: "flex", gap: 8, marginBottom: 18, flexWrap: "wrap" }}>
        <button className={"chip" + (!filter ? " on" : "")} onClick={() => setFilter("")}>All</button>
        {Object.entries(TARGET_META).map(([k, v]) => (
          <button key={k} className={"chip" + (filter === k ? " on" : "")} onClick={() => setFilter(k)}>{v.label}</button>
        ))}
      </div>
      {!items ? [...Array(4)].map((_, i) => <div key={i} className="skeleton" style={{ height: 110, borderRadius: 14, marginBottom: 12 }} />)
        : shown.length === 0 ? <Empty icon="target" title="No listings" sub="Be the first to post what you're looking for." />
        : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {shown.map((l) => <ListingCard key={l.id} l={l} onOpenEntity={onOpenEntity} />)}
          </div>}
      {composing && <ListingComposer onClose={() => setComposing(false)} onPosted={() => { setComposing(false); load(); }} />}
    </PageShell>
  );
}

function ListingCard({ l, onOpenEntity }) {
  const owner = l.profiles || l.organizations;
  const ownerKind = l.owner_org_id ? "org" : "person";
  const ownerId = l.owner_org_id || l.owner_profile_id;
  return (
    <div className="card fade-up" style={{ padding: 18 }}>
      <div style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 12 }}>
        <Avatar name={owner?.name || "?"} type={ownerKind === "org" ? owner?.type : owner?.role_type} size={42} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <button onClick={() => owner && onOpenEntity(ownerKind, ownerId)} style={{ background: "none", border: "none", padding: 0, fontWeight: 700, fontSize: 15.5, letterSpacing: "-0.01em", textAlign: "left" }}>{owner?.name || "Someone"}</button>
          <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{ownerKind === "org" ? (TYPE_META[owner?.type] || {}).label : (window.ROLE_LABEL || {})[owner?.role_type] || owner?.activity || "Member"}</div>
        </div>
        <span className="badge" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)", fontSize: 12 }}><Icon name="target" size={13} />{(TARGET_META[l.target_type] || {}).label}</span>
      </div>
      <p style={{ fontSize: 15, lineHeight: 1.55, color: "var(--ink)" }}>{l.description}</p>
      <div style={{ display: "flex", gap: 7, flexWrap: "wrap", marginTop: 12 }}>
        {l.field && <span className="tag" style={{ borderColor: "var(--accent)", color: "var(--accent-ink)", background: "var(--accent-soft)" }}>{l.field}</span>}
        {(l.skills || []).map((s) => <span key={s} className="tag">{s}</span>)}
      </div>
    </div>
  );
}

function ListingComposer({ onClose, onPosted }) {
  const [target, setTarget] = useState("cofounder");
  const [field, setField] = useState("");
  const [skills, setSkills] = useState("");
  const [desc, setDesc] = useState("");
  const [as, setAs] = useState("me");
  const [orgs, setOrgs] = useState([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    window.DB.getProfileFull(window.DB.state.user.id).then((p) => setOrgs((p.memberships || []).map((m) => m.organizations).filter(Boolean)));
  }, []);
  async function submit() {
    if (!desc.trim()) return;
    setBusy(true);
    await window.DB.postListing({ target_type: target, field: field || null, skills: skills.split(",").map((s) => s.trim()).filter(Boolean), description: desc.trim(), asOrgId: as === "me" ? null : as });
    setBusy(false); onPosted();
  }
  return (
    <Modal onClose={onClose} width={560}>
      <div style={{ padding: "22px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 20 }}>Post a listing</h2>
        <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding: 7 }}><Icon name="x" size={18} /></button>
      </div>
      <div className="scroll" style={{ padding: 24, maxHeight: "62vh", display: "flex", flexDirection: "column", gap: 16 }}>
        <div>
          <label className="label">Post as</label>
          <select className="field" value={as} onChange={(e) => setAs(e.target.value)}>
            <option value="me">Myself</option>
            {orgs.map((o) => <option key={o.id} value={o.id}>{o.name} (org)</option>)}
          </select>
        </div>
        <div>
          <label className="label">I'm looking for a…</label>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
            {Object.entries(TARGET_META).map(([k, v]) => (
              <button key={k} type="button" onClick={() => setTarget(k)} className={"chip" + (target === k ? " on" : "")}>{v.label}</button>
            ))}
          </div>
        </div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}>
            <label className="label">Field <span style={{ fontWeight: 500, color: "var(--ink-3)" }}>(optional)</span></label>
            <select className="field" value={field} onChange={(e) => setField(e.target.value)}>
              <option value="">Any</option>
              {window.REF.INDUSTRIES.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
          </div>
          <div style={{ flex: 1 }}>
            <label className="label">Skills <span style={{ fontWeight: 500, color: "var(--ink-3)" }}>(comma-sep)</span></label>
            <input className="field" value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="ML, Go" />
          </div>
        </div>
        <div>
          <label className="label">Description</label>
          <textarea className="field" rows={4} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="What exactly are you looking for?" style={{ resize: "vertical" }} />
        </div>
      </div>
      <div style={{ padding: "16px 24px", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !desc.trim()} onClick={submit}>{busy ? <Spinner size={16} /> : <><Icon name="send" size={15} />Post listing</>}</button>
      </div>
    </Modal>
  );
}

/* ---------------- EVENTS ---------------- */
function EventsView({ onOpenEntity }) {
  const [items, setItems] = useState(null);
  const [composing, setComposing] = useState(false);
  const [selected, setSelected] = useState(null);
  const load = useCallback(() => window.DB.getEvents().then(setItems), []);
  useEffect(() => { load(); }, [load]);
  const now = Date.now();
  const upcoming = (items || []).filter((e) => new Date(e.starts_at).getTime() >= now - 36e5);
  return (
    <PageShell title="Events" sub="Meetups, demo nights and office hours around Munich."
      action={<button className="btn btn-primary" onClick={() => setComposing(true)}><Icon name="plus" size={16} />Create event</button>}>
      {!items ? [...Array(3)].map((_, i) => <div key={i} className="skeleton" style={{ height: 96, borderRadius: 14, marginBottom: 12 }} />)
        : upcoming.length === 0 ? <Empty icon="calendar" title="No upcoming events" />
        : <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {upcoming.map((e) => <EventCard key={e.id} e={e} onOpen={() => setSelected(e)} />)}
          </div>}
      {composing && <EventComposer onClose={() => setComposing(false)} onPosted={() => { setComposing(false); load(); }} />}
      {selected && <EventModal e={selected} onOpenEntity={onOpenEntity} onClose={() => setSelected(null)} />}
    </PageShell>
  );
}

function EventModal({ e, onOpenEntity, onClose }) {
  const EventDrawer = window.EventDrawer;
  return (
    <Modal onClose={onClose} width={520}>
      <div style={{ display: "flex", justifyContent: "flex-end", padding: "12px 14px 0" }}>
        <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding: 7 }}><Icon name="x" size={18} /></button>
      </div>
      <div className="scroll" style={{ padding: "4px 24px 26px", maxHeight: "78vh" }}>
        <EventDrawer e={e} onOpenEntity={(k, id) => { onClose(); onOpenEntity(k, id); }} />
      </div>
    </Modal>
  );
}

function EventCard({ e, onOpen }) {
  const d = new Date(e.starts_at);
  return (
    <button onClick={onOpen} className="card fade-up" style={{ display: "flex", gap: 16, padding: 16, alignItems: "center", textAlign: "left", cursor: "pointer", width: "100%" }}>
      <div style={{ flex: "0 0 auto", width: 60, textAlign: "center", borderRadius: 12, border: "1px solid var(--border)", overflow: "hidden", background: "var(--surface-2)" }}>
        <div style={{ background: "var(--t-event)", color: "var(--paper)", fontSize: 10.5, fontWeight: 700, letterSpacing: "0.08em", padding: "3px 0", textTransform: "uppercase" }}>{d.toLocaleDateString("en-GB", { month: "short" })}</div>
        <div style={{ fontSize: 24, fontWeight: 800, padding: "5px 0 6px" }}>{d.getDate()}</div>
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 16, letterSpacing: "-0.01em" }}>{e.title}</div>
        <div className="clamp-2" style={{ fontSize: 13.5, color: "var(--ink-2)", marginTop: 3 }}>{e.description}</div>
        <div style={{ display: "flex", gap: 14, marginTop: 9, fontSize: 12.5, color: "var(--ink-3)", fontWeight: 600 }}>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Icon name="clock" size={14} />{d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}</span>
          <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Icon name="pinIcon" size={14} />{e._hub || "Munich"}</span>
          {e.profiles && <span style={{ display: "flex", alignItems: "center", gap: 5 }}><Icon name="user" size={14} />{e.profiles.name}</span>}
        </div>
      </div>
      <span className="btn btn-outline btn-sm" style={{ pointerEvents: "none" }}>View<Icon name="chevron" size={14} /></span>
    </button>
  );
}

function EventComposer({ onClose, onPosted }) {
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [when, setWhen] = useState("");
  const [hub, setHub] = useState(window.REF.HUBS[0].n);
  const [busy, setBusy] = useState(false);
  async function submit() {
    if (!title.trim() || !when) return;
    setBusy(true);
    const h = window.REF.HUBS.find((x) => x.n === hub);
    await window.DB.createEvent({ title: title.trim(), description: desc.trim(), starts_at: new Date(when).toISOString(), lat: h.lat, lng: h.lng, _hub: h.n });
    setBusy(false); onPosted();
  }
  return (
    <Modal onClose={onClose} width={540}>
      <div style={{ padding: "22px 24px", borderBottom: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
        <h2 style={{ fontSize: 20 }}>Create event</h2>
        <button className="btn btn-ghost btn-sm" onClick={onClose} style={{ padding: 7 }}><Icon name="x" size={18} /></button>
      </div>
      <div className="scroll" style={{ padding: 24, maxHeight: "62vh", display: "flex", flexDirection: "column", gap: 16 }}>
        <div><label className="label">Title</label><input className="field" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Founders Coffee" /></div>
        <div><label className="label">Description</label><textarea className="field" rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} style={{ resize: "vertical" }} placeholder="What's it about?" /></div>
        <div style={{ display: "flex", gap: 12 }}>
          <div style={{ flex: 1 }}><label className="label">When</label><input className="field" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
          <div style={{ flex: 1 }}><label className="label">Location</label>
            <select className="field" value={hub} onChange={(e) => setHub(e.target.value)}>{window.REF.HUBS.map((h) => <option key={h.n} value={h.n}>{h.n}</option>)}</select>
          </div>
        </div>
        <p style={{ fontSize: 12.5, color: "var(--ink-3)" }}>Pins drop at the district centroid. <span className="mono">{/* TODO: let host click the map to place an exact lat/lng */}</span></p>
      </div>
      <div style={{ padding: "16px 24px", borderTop: "1px solid var(--border)", display: "flex", justifyContent: "flex-end", gap: 10 }}>
        <button className="btn btn-ghost" onClick={onClose}>Cancel</button>
        <button className="btn btn-primary" disabled={busy || !title.trim() || !when} onClick={submit}>{busy ? <Spinner size={16} /> : <><Icon name="plus" size={16} />Create event</>}</button>
      </div>
    </Modal>
  );
}

/* ---------------- CONNECTIONS ---------------- */
function ConnectionsView({ onOpenEntity }) {
  const [items, setItems] = useState(null);
  const load = useCallback(() => window.DB.getConnections().then(setItems), []);
  useEffect(() => { load(); }, [load]);
  async function respond(id, status) { await window.DB.respondConnect(id, status); load(); }

  const incoming = (items || []).filter((c) => c.direction === "in" && c.status === "pending");
  const outgoing = (items || []).filter((c) => c.direction === "out" && c.status === "pending");
  const accepted = (items || []).filter((c) => c.status === "accepted");

  const Row = ({ c, children }) => (
    <div className="card fade-up" style={{ display: "flex", gap: 12, alignItems: "center", padding: 14 }}>
      <Avatar name={c.other?.name || "?"} size={44} />
      <button onClick={() => c.other && onOpenEntity("person", c.other.id)} style={{ flex: 1, minWidth: 0, background: "none", border: "none", textAlign: "left", padding: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>{c.other?.name}</div>
        <div className="clamp-2" style={{ fontSize: 13, color: "var(--ink-3)", marginTop: 2 }}>{c.other?.bio}</div>
      </button>
      {children}
    </div>
  );

  return (
    <PageShell title="Connections" sub="Requests and people you're connected with.">
      {!items ? [...Array(3)].map((_, i) => <div key={i} className="skeleton" style={{ height: 76, borderRadius: 14, marginBottom: 10 }} />) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <Section label="Incoming requests" count={incoming.length}>
            {incoming.length === 0 ? <Empty icon="users" title="No incoming requests" /> :
              incoming.map((c) => <Row key={c.id} c={c}>
                <div style={{ display: "flex", gap: 8 }}>
                  <button className="btn btn-primary btn-sm" onClick={() => respond(c.id, "accepted")}><Icon name="check" size={15} />Accept</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => respond(c.id, "declined")}>Decline</button>
                </div>
              </Row>)}
          </Section>
          <Section label="Sent" count={outgoing.length}>
            {outgoing.length === 0 ? <Empty icon="send" title="No pending sent requests" /> :
              outgoing.map((c) => <Row key={c.id} c={c}><span className="chip" style={{ pointerEvents: "none" }}><Icon name="clock" size={14} />Pending</span></Row>)}
          </Section>
          <Section label="Connected" count={accepted.length}>
            {accepted.length === 0 ? <Empty icon="heart" title="No connections yet" sub="Find people on the map and send a request." /> :
              accepted.map((c) => <Row key={c.id} c={c}><span className="badge" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)" }}><Icon name="check" size={13} />Connected</span></Row>)}
          </Section>
        </div>
      )}
    </PageShell>
  );
}

function Section({ label, count, children }) {
  return (
    <div>
      <SectionTitle count={count}>{label}</SectionTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>{children}</div>
    </div>
  );
}

Object.assign(window, { ListingsView, EventsView, ConnectionsView, PageShell });
