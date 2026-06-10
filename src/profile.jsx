/* ============================================================
   VentureGo — entity detail (person & organization)
   Used both in the map drawer and as full pages. Parent/child
   joins handled in the data layer (getProfileFull / getOrgFull).
   ============================================================ */

function useListingsFor(predicate, dep) {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let live = true;
    window.DB.getListings().then((all) => { if (live) setItems(all.filter(predicate)); });
    return () => { live = false; };
  }, [dep]);
  return items;
}

function ListingRow({ l }) {
  return (
    <div style={{ display: "flex", gap: 11, padding: "12px 0", borderTop: "1px solid var(--border)" }}>
      <div style={{ width: 30, height: 30, flex: "0 0 auto", borderRadius: 8, background: "var(--accent-soft)", color: "var(--accent-ink)", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <Icon name="target" size={16} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div style={{ display: "flex", gap: 7, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontWeight: 700, fontSize: 13.5 }}>Looking for: {(TARGET_META[l.target_type] || {}).label || l.target_type}</span>
          {l.field && <span className="tag">{l.field}</span>}
        </div>
        <p style={{ fontSize: 13.5, color: "var(--ink-2)", marginTop: 3, lineHeight: 1.45 }}>{l.description}</p>
        {l.skills && l.skills.length > 0 && (
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginTop: 7 }}>
            {l.skills.map((s) => <span key={s} className="tag" style={{ fontSize: 11.5 }}>{s}</span>)}
          </div>
        )}
      </div>
    </div>
  );
}

function SkillPills({ skills }) {
  if (!skills || !skills.length) return null;
  return (
    <div style={{ display: "flex", gap: 7, flexWrap: "wrap" }}>
      {skills.map((s) => (
        <span key={s} style={{ border: "1px solid var(--border-strong)", borderRadius: 99, padding: "5px 12px", fontSize: 13, fontWeight: 600, color: "var(--ink-2)", background: "var(--surface)" }}>{s}</span>
      ))}
    </div>
  );
}

function SectionTitle({ children, count }) {
  return (
    <div style={{ display: "flex", alignItems: "baseline", gap: 8, margin: "26px 0 12px" }}>
      <h3 style={{ fontSize: 13, textTransform: "uppercase", letterSpacing: "0.08em", fontFamily: "var(--font-mono)", color: "var(--ink-3)", fontWeight: 600 }}>{children}</h3>
      {count != null && <span style={{ fontSize: 12, color: "var(--ink-3)", fontWeight: 600 }}>{count}</span>}
      <div style={{ flex: 1, height: 1, background: "var(--border)" }} />
    </div>
  );
}

/* ---------------- PERSON ---------------- */
function PersonDetail({ id, onOpenEntity, embedded }) {
  const [p, setP] = useState(null);
  const [conn, setConn] = useState(() => window.DB.connectionState(id));
  const listings = useListingsFor((l) => l.owner_profile_id === id, id);
  useEffect(() => { let live = true; window.DB.getProfileFull(id).then((d) => live && setP(d)); return () => { live = false; }; }, [id]);

  const isMe = window.DB.state.user && id === window.DB.state.user.id;
  async function connect() { await window.DB.sendConnect(id); setConn(window.DB.connectionState(id)); }

  if (!p) return <DetailSkeleton />;
  const role = p.role_type || "member";
  const rm = TYPE_META[role] || TYPE_META.member;
  const skills = p.founder_details?.skills || [];
  const ipd = p.investor_profile_details, mpd = p.mentor_profile_details, spd = p.service_provider_profile_details;
  const facts = [];
  if (ipd) { ipd.invest_focus && facts.push(["Invest focus", ipd.invest_focus]); ipd.stage_focus && facts.push(["Stage focus", ipd.stage_focus]); ipd.check_size && facts.push(["Typical check", "€" + Number(ipd.check_size).toLocaleString()]); }
  if (mpd && mpd.expertise) facts.push(["Expertise", mpd.expertise]);
  if (spd) { spd.service_type && facts.push(["Service", spd.service_type]); spd.specialty && facts.push(["Specialty", spd.specialty]); }
  return (
    <div className="fade-up">
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <Avatar name={p.name} type={role} size={embedded ? 56 : 72} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <span className="badge" style={{ background: `color-mix(in oklch, ${typeColor(role)} 13%, white)`, color: `color-mix(in oklch, ${typeColor(role)} 78%, black)` }}>
            <Icon name={rm.icon} size={12} />{rm.label}
          </span>
          <h2 style={{ fontSize: embedded ? 22 : 27, marginTop: 8, letterSpacing: "-0.03em" }}>{p.name}</h2>
          {(p.activity || p.workplace) && (
            <div style={{ fontSize: 14, color: "var(--ink-2)", fontWeight: 600, marginTop: 4 }}>
              {p.activity}{p.activity && p.workplace ? " · " : ""}{p.workplace && <span style={{ color: "var(--ink-3)", fontWeight: 500 }}>{p.workplace}</span>}
            </div>
          )}
          {p.linkedin_url && (
            <a href={p.linkedin_url} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--t-vc)", fontWeight: 600, marginTop: 6 }}>
              <Icon name="link" size={14} /> LinkedIn
            </a>
          )}
        </div>
      </div>

      {!isMe && (
        <div style={{ display: "flex", gap: 8, marginTop: 18 }}>
          {conn.status === "none" && <button className="btn btn-primary" onClick={connect}><Icon name="plus" size={16} />Connect</button>}
          {conn.status === "pending" && <button className="btn btn-outline" disabled><Icon name="clock" size={15} />{conn.direction === "out" ? "Request sent" : "Wants to connect"}</button>}
          {conn.status === "accepted" && <button className="btn btn-outline" disabled style={{ color: "var(--accent-ink)", borderColor: "var(--accent)" }}><Icon name="check" size={16} />Connected</button>}
        </div>
      )}

      {p.bio && <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.55, color: "var(--ink-2)" }}>{p.bio}</p>}

      {facts.length > 0 && (
        <><SectionTitle>{rm.label} details</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {facts.map(([k, v]) => (
              <div key={k} className="card" style={{ padding: "11px 13px", boxShadow: "none", background: "var(--surface-2)", border: "1px solid var(--border)", gridColumn: k === "Expertise" || k === "Specialty" ? "1 / -1" : "auto" }}>
                <div className="mono" style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)" }}>{k}</div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 3 }}>{v}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {skills.length > 0 && (<><SectionTitle>Skills</SectionTitle><SkillPills skills={skills} /></>)}

      {listings && listings.length > 0 && (
        <><SectionTitle count={listings.length}>Looking for</SectionTitle>{listings.map((l) => <ListingRow key={l.id} l={l} />)}</>
      )}

      {p.memberships && p.memberships.length > 0 && (
        <><SectionTitle count={p.memberships.length}>Works at</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {p.memberships.map((m, i) => m.organizations && (
              <button key={i} onClick={() => onOpenEntity("org", m.organizations.id)} className="card" style={{ display: "flex", gap: 12, alignItems: "center", padding: "11px 13px", textAlign: "left", cursor: "pointer" }}>
                <Avatar name={m.organizations.name} type={m.organizations.type} size={38} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{m.organizations.name}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{m.role} · {(TYPE_META[m.organizations.type] || {}).label}</div>
                </div>
                <Icon name="chevron" size={16} style={{ color: "var(--ink-3)" }} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------- ORGANIZATION ---------------- */
function OrgDetail({ id, onOpenEntity, embedded }) {
  const [o, setO] = useState(null);
  const listings = useListingsFor((l) => l.owner_org_id === id, id);
  useEffect(() => { let live = true; window.DB.getOrgFull(id).then((d) => live && setO(d)); return () => { live = false; }; }, [id]);
  if (!o) return <DetailSkeleton />;
  const m = TYPE_META[o.type] || TYPE_META.startup;
  const sd = o.startup_details, vd = o.investor_details;
  const facts = [];
  if (sd) { sd.industry && facts.push(["Industry", sd.industry]); sd.stage && facts.push(["Stage", sd.stage]); sd.team_size && facts.push(["Team size", sd.team_size]); sd.founded_year && facts.push(["Founded", sd.founded_year]); sd.niche && facts.push(["Niche", sd.niche]); }
  if (vd) { vd.invest_focus && facts.push(["Focus", vd.invest_focus]); vd.stage_focus && facts.push(["Stage focus", vd.stage_focus]); vd.check_size && facts.push(["Typical check", "€" + Number(vd.check_size).toLocaleString()]); vd.aum != null && facts.push(["AUM", "€" + (Number(vd.aum) / 1e6).toFixed(0) + "M"]); }

  return (
    <div className="fade-up">
      <div style={{ display: "flex", gap: 16, alignItems: "flex-start" }}>
        <Avatar name={o.name} type={o.type} size={embedded ? 56 : 72} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <TypeBadge type={o.type} />
          <h2 style={{ fontSize: embedded ? 22 : 27, marginTop: 8, letterSpacing: "-0.03em" }}>{o.name}</h2>
          {o.website && (
            <a href={o.website} target="_blank" rel="noreferrer" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 13, color: "var(--t-vc)", fontWeight: 600, marginTop: 6 }}>
              <Icon name="globe" size={14} /> {o.website.replace(/^https?:\/\//, "")}
            </a>
          )}
        </div>
      </div>

      {o.description && <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.55, color: "var(--ink-2)" }}>{o.description}</p>}

      {facts.length > 0 && (
        <><SectionTitle>{m.label} details</SectionTitle>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
            {facts.map(([k, v]) => (
              <div key={k} className="card" style={{ padding: "11px 13px", boxShadow: "none", background: "var(--surface-2)", border: "1px solid var(--border)" }}>
                <div className="mono" style={{ fontSize: 10.5, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-3)" }}>{k}</div>
                <div style={{ fontWeight: 700, fontSize: 15, marginTop: 3, textTransform: k === "Stage" ? "capitalize" : "none" }}>{v}</div>
              </div>
            ))}
          </div>
        </>
      )}

      {listings && listings.length > 0 && (
        <><SectionTitle count={listings.length}>Looking for</SectionTitle>{listings.map((l) => <ListingRow key={l.id} l={l} />)}</>
      )}

      {o.members && o.members.length > 0 && (
        <><SectionTitle count={o.members.length}>Members who work here</SectionTitle>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {o.members.map((mb, i) => mb.profiles && (
              <button key={i} onClick={() => onOpenEntity("person", mb.profiles.id)} className="card" style={{ display: "flex", gap: 12, alignItems: "center", padding: "11px 13px", textAlign: "left", cursor: "pointer" }}>
                <Avatar name={mb.profiles.name} size={38} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{mb.profiles.name}</div>
                  <div style={{ fontSize: 12.5, color: "var(--ink-3)" }}>{mb.role}</div>
                </div>
                <Icon name="chevron" size={16} style={{ color: "var(--ink-3)" }} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function DetailSkeleton() {
  return (
    <div>
      <div style={{ display: "flex", gap: 16 }}>
        <div className="skeleton" style={{ width: 72, height: 72, borderRadius: "50%" }} />
        <div style={{ flex: 1, paddingTop: 8 }}>
          <div className="skeleton" style={{ width: 80, height: 18, marginBottom: 12 }} />
          <div className="skeleton" style={{ width: "70%", height: 26 }} />
        </div>
      </div>
      <div className="skeleton" style={{ width: "100%", height: 60, marginTop: 22 }} />
      <div className="skeleton" style={{ width: "100%", height: 120, marginTop: 16 }} />
    </div>
  );
}

/* full-page wrapper */
function EntityPage({ kind, id, onOpenEntity, onBack }) {
  return (
    <div className="scroll" style={{ height: "100%", background: "var(--paper)" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "28px 28px 80px" }}>
        <button className="btn btn-ghost btn-sm" onClick={onBack} style={{ marginBottom: 20, paddingLeft: 0 }}><Icon name="arrowLeft" size={16} />Back to map</button>
        <div className="card" style={{ padding: "32px 34px" }}>
          {kind === "person" ? <PersonDetail id={id} onOpenEntity={onOpenEntity} /> : <OrgDetail id={id} onOpenEntity={onOpenEntity} />}
        </div>
      </div>
    </div>
  );
}

Object.assign(window, { PersonDetail, OrgDetail, EntityPage, ListingRow, SkillPills, SectionTitle, useListingsFor });
