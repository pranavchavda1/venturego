/* ============================================================
   VentureGo — HERO: map + synced list split view
   Airbnb-style. Leaflet map (left) ↔ scrollable results (right).
   Bounding-box fetch on move; click list ↔ highlight pin ↔ drawer.
   ============================================================ */
const MUNICH = { lat: 48.1374, lng: 11.5755, zoom: 12.4 };
const ORG_TYPES = ["startup", "vc", "support_infra"];
const PERSON_ROLES = ["founder", "investor", "mentor", "service_provider", "member"];
const ALL_TYPES = [...ORG_TYPES, ...PERSON_ROLES, "event"];

function fmtEvent(iso) {
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) + " · " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
}

const TILES = {
  light: "https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png",
  voyager: "https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png",
  dark: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png",
};

function MapView({ onOpenEntity, mapStyle = "light" }) {
  const mapEl = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);
  const markersRef = useRef({});
  const debRef = useRef(null);

  const [bounds, setBounds] = useState(null);
  const [center, setCenter] = useState(MUNICH);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(true);
  const [listingsIdx, setListingsIdx] = useState(null); // ownerKey -> Set(target_type)

  const [active, setActive] = useState(null);   // item.key
  const [hover, setHover] = useState(null);
  const [detail, setDetail] = useState(null);    // { kind, id, key }

  // filters — opt-in: empty set means "no filter" → show everything
  const [types, setTypes] = useState(() => new Set());
  const [field, setField] = useState("");
  const [lookingFor, setLookingFor] = useState("");
  const [search, setSearch] = useState("");

  /* ---- init leaflet once ---- */
  useEffect(() => {
    const map = L.map(mapEl.current, { zoomControl: true, attributionControl: true, preferCanvas: false }).setView([MUNICH.lat, MUNICH.lng], MUNICH.zoom);
    L.tileLayer(TILES[mapStyle] || TILES.light, {
      subdomains: "abcd", maxZoom: 19,
      attribution: '&copy; OpenStreetMap &copy; CARTO',
    }).addTo(map);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const onMove = () => {
      const b = map.getBounds(), c = map.getCenter();
      setCenter({ lat: c.lat, lng: c.lng });
      clearTimeout(debRef.current);
      setLoading(true);
      debRef.current = setTimeout(() => {
        setBounds({ minLat: b.getSouth(), maxLat: b.getNorth(), minLng: b.getWest(), maxLng: b.getEast() });
      }, 350);
    };
    map.on("moveend", onMove);
    onMove();
    return () => { map.off("moveend", onMove); map.remove(); };
  }, []);

  /* ---- fetch on bounds ---- */
  useEffect(() => {
    if (!bounds) return;
    let live = true;
    setLoading(true);
    Promise.all([window.DB.fetchMap(bounds), window.DB.getListings()]).then(([res, listings]) => {
      if (!live) return;
      const idx = {};
      listings.forEach((l) => {
        const k = l.owner_org_id ? "org-" + l.owner_org_id : "person-" + l.owner_profile_id;
        (idx[k] = idx[k] || new Set()).add(l.target_type);
      });
      setListingsIdx(idx);
      setResults(res);
      setLoading(false);
    });
    return () => { live = false; };
  }, [bounds]);

  /* ---- build unified items ---- */
  const items = useMemo(() => {
    if (!results) return [];
    const out = [];
    results.orgs.forEach((o) => {
      if (o.lat == null) return;
      out.push({ key: "org-" + o.id, kind: "org", entityId: o.id, type: o.type, lat: o.lat, lng: o.lng,
        name: o.name, sub: o.description || (TYPE_META[o.type] || {}).label,
        lookKey: "org-" + o.id, fieldText: ((o.startup_details?.industry || "") + " " + (o.startup_details?.niche || "") + " " + (o.investor_details?.invest_focus || "")).toLowerCase(),
        meta: o.startup_details ? `${o.startup_details.stage || ""} · ${o.startup_details.industry || ""}` : o.investor_details ? `${o.investor_details.invest_focus || ""}` : (TYPE_META[o.type] || {}).label });
    });
    results.pins.forEach((p) => {
      if (p.pin_type !== "availability" || !p.profiles) return;
      const role = p.profiles.role_type || "member";
      out.push({ key: "pin-" + p.id, kind: "person", entityId: p.profiles.id, type: role, lat: p.lat, lng: p.lng,
        name: p.profiles.name, sub: p.label, available: p.available_at, lookKey: "person-" + p.profiles.id,
        fieldText: "", meta: (window.ROLE_LABEL || {})[role] || "Person" });
    });
    results.events.forEach((e) => {
      out.push({ key: "ev-" + e.id, kind: "event", entityId: e.id, type: "event", lat: e.lat, lng: e.lng,
        name: e.title, sub: e.description, raw: e, fieldText: "", meta: fmtEvent(e.starts_at) });
    });
    return out;
  }, [results]);

  /* ---- apply filters ---- */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      // type chips are opt-in: nothing selected = show all; otherwise OR / union
      if (types.size > 0) {
        const tt = it.kind === "event" ? "event" : it.type;
        if (!types.has(tt)) return false;
      }
      if (field && it.kind === "org" && !it.fieldText.includes(field.toLowerCase())) return false;
      if (field && it.kind !== "org") return false;
      if (lookingFor) {
        const set = listingsIdx && listingsIdx[it.lookKey];
        if (!set || !set.has(lookingFor)) return false;
      }
      if (q && !(it.name.toLowerCase().includes(q) || (it.sub || "").toLowerCase().includes(q) || it.meta.toLowerCase().includes(q))) return false;
      return true;
    }).map((it) => ({ ...it, dist: (it.lat - center.lat) ** 2 + (it.lng - center.lng) ** 2 }))
      .sort((a, b) => a.dist - b.dist);
  }, [items, types, field, lookingFor, search, listingsIdx, center]);

  /* ---- render markers ---- */
  useEffect(() => {
    const lg = layerRef.current; if (!lg) return;
    lg.clearLayers(); markersRef.current = {};
    filtered.forEach((it) => {
      const icon = L.divIcon({ className: "", html: makePinHTML(it.type, {}), iconSize: [0, 0], iconAnchor: [0, 0] });
      const mk = L.marker([it.lat, it.lng], { icon, riseOnHover: true, zIndexOffset: it.kind === "event" ? 100 : 0 });
      mk.on("click", () => select(it));
      mk.on("mouseover", () => setHover(it.key));
      mk.on("mouseout", () => setHover(null));
      mk.addTo(lg);
      markersRef.current[it.key] = mk;
    });
  }, [filtered]);

  /* ---- highlight active/hover ---- */
  useEffect(() => {
    const hi = hover || active;
    Object.entries(markersRef.current).forEach(([k, mk]) => {
      const el = mk.getElement(); if (!el) return;
      const pin = el.querySelector(".vg-pin"); if (!pin) return;
      pin.classList.toggle("active", k === hi);
      pin.classList.toggle("dim", !!active && k !== active && k !== hover);
    });
  }, [hover, active, filtered]);

  function select(it) {
    setActive(it.key);
    setDetail(it.kind === "event" ? { kind: "event", raw: it.raw, key: it.key } : { kind: it.kind === "org" ? "org" : "person", id: it.entityId, key: it.key });
    if (mapRef.current) mapRef.current.panTo([it.lat, it.lng], { animate: true, duration: 0.4 });
  }
  function closeDetail() { setDetail(null); setActive(null); }

  const counts = useMemo(() => {
    const c = { org: 0, person: 0, event: 0 };
    filtered.forEach((it) => { c[it.kind === "org" ? "org" : it.kind]++; });
    return c;
  }, [filtered]);

  return (
    <div style={{ display: "flex", height: "100%", minHeight: 0 }}>
      {/* MAP */}
      <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
        <div ref={mapEl} style={{ position: "absolute", inset: 0 }} />
        {/* searching pill */}
        <div style={{ position: "absolute", top: 16, left: "50%", transform: "translateX(-50%)", zIndex: 500, transition: "opacity .2s", opacity: loading ? 1 : 0, pointerEvents: "none" }}>
          <div className="card" style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 14px", borderRadius: 99, boxShadow: "var(--shadow)", fontSize: 13, fontWeight: 600, color: "var(--ink-2)" }}>
            <Spinner size={15} /> Searching this area…
          </div>
        </div>
        {/* legend */}
        <Legend />
      </div>

      {/* LIST PANEL */}
      <div style={{ position: "relative", width: 442, flex: "0 0 442px", borderLeft: "1px solid var(--border)", background: "var(--paper)", display: "flex", flexDirection: "column", minHeight: 0 }}>
        <FilterBar {...{ types, setTypes, field, setField, lookingFor, setLookingFor, search, setSearch, counts }} />
        <div className="scroll" style={{ flex: 1, minHeight: 0, padding: "8px 14px 24px" }}>
          {!results ? (
            [...Array(5)].map((_, i) => <div key={i} className="skeleton" style={{ height: 92, borderRadius: 14, marginBottom: 10 }} />)
          ) : filtered.length === 0 ? (
            <Empty icon="search" title="Nothing here yet" sub="Pan the map or loosen your filters." />
          ) : (
            filtered.map((it) => (
              <ResultCard key={it.key} it={it} active={active === it.key} onHover={setHover} onClick={() => select(it)} />
            ))
          )}
        </div>

        {/* DETAIL DRAWER */}
        {detail && (
          <div className="slide-in" style={{ position: "absolute", inset: 0, background: "var(--surface)", display: "flex", flexDirection: "column", zIndex: 20, boxShadow: "-12px 0 40px oklch(0.3 0.02 60 / 0.1)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
              <button className="btn btn-ghost btn-sm" onClick={closeDetail} style={{ paddingLeft: 6 }}><Icon name="arrowLeft" size={16} />Results</button>
              {detail.kind !== "event" && (
                <button className="btn btn-outline btn-sm" onClick={() => onOpenEntity(detail.kind, detail.id)}>Open full page<Icon name="chevron" size={14} /></button>
              )}
            </div>
            <div className="scroll" style={{ flex: 1, padding: "22px 22px 40px" }}>
              {detail.kind === "person" && <PersonDetail id={detail.id} onOpenEntity={onOpenEntity} embedded />}
              {detail.kind === "org" && <OrgDetail id={detail.id} onOpenEntity={onOpenEntity} embedded />}
              {detail.kind === "event" && <EventDrawer e={detail.raw} onOpenEntity={onOpenEntity} />}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================================
   BROWSE — same functionality as the map view, WITHOUT the map.
   A/B test surface: identical search / filters / result cards /
   detail drawer, just no Leaflet canvas. Fetches every geolocated
   entity (world bounds) instead of a moving bounding box.
   ============================================================ */
const WORLD_BOUNDS = { minLat: -90, maxLat: 90, minLng: -180, maxLng: 180 };

function BrowseView({ onOpenEntity }) {
  const [results, setResults] = useState(null);
  const [listingsIdx, setListingsIdx] = useState(null);

  const [active, setActive] = useState(null);
  const [detail, setDetail] = useState(null);

  // filters — identical set to the map view (opt-in; empty = show everything)
  const [types, setTypes] = useState(() => new Set());
  const [field, setField] = useState("");
  const [lookingFor, setLookingFor] = useState("");
  const [search, setSearch] = useState("");

  /* ---- fetch everything once ---- */
  useEffect(() => {
    let live = true;
    Promise.all([window.DB.fetchMap(WORLD_BOUNDS), window.DB.getListings()]).then(([res, listings]) => {
      if (!live) return;
      const idx = {};
      listings.forEach((l) => {
        const k = l.owner_org_id ? "org-" + l.owner_org_id : "person-" + l.owner_profile_id;
        (idx[k] = idx[k] || new Set()).add(l.target_type);
      });
      setListingsIdx(idx);
      setResults(res);
    });
    return () => { live = false; };
  }, []);

  /* ---- build unified items (same shape as the map) ---- */
  const items = useMemo(() => {
    if (!results) return [];
    const out = [];
    results.orgs.forEach((o) => {
      out.push({ key: "org-" + o.id, kind: "org", entityId: o.id, type: o.type,
        name: o.name, sub: o.description || (TYPE_META[o.type] || {}).label,
        lookKey: "org-" + o.id, fieldText: ((o.startup_details?.industry || "") + " " + (o.startup_details?.niche || "") + " " + (o.investor_details?.invest_focus || "")).toLowerCase(),
        meta: o.startup_details ? `${o.startup_details.stage || ""} · ${o.startup_details.industry || ""}` : o.investor_details ? `${o.investor_details.invest_focus || ""}` : (TYPE_META[o.type] || {}).label });
    });
    results.pins.forEach((p) => {
      if (p.pin_type !== "availability" || !p.profiles) return;
      const role = p.profiles.role_type || "member";
      out.push({ key: "pin-" + p.id, kind: "person", entityId: p.profiles.id, type: role,
        name: p.profiles.name, sub: p.label, available: p.available_at, lookKey: "person-" + p.profiles.id,
        fieldText: "", meta: (window.ROLE_LABEL || {})[role] || "Person" });
    });
    results.events.forEach((e) => {
      out.push({ key: "ev-" + e.id, kind: "event", entityId: e.id, type: "event",
        name: e.title, sub: e.description, raw: e, fieldText: "", meta: fmtEvent(e.starts_at) });
    });
    return out;
  }, [results]);

  /* ---- apply the exact same filters ---- */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      // type chips are opt-in: nothing selected = show all; otherwise OR / union
      if (types.size > 0) {
        const tt = it.kind === "event" ? "event" : it.type;
        if (!types.has(tt)) return false;
      }
      if (field && it.kind === "org" && !it.fieldText.includes(field.toLowerCase())) return false;
      if (field && it.kind !== "org") return false;
      if (lookingFor) {
        const set = listingsIdx && listingsIdx[it.lookKey];
        if (!set || !set.has(lookingFor)) return false;
      }
      if (q && !(it.name.toLowerCase().includes(q) || (it.sub || "").toLowerCase().includes(q) || it.meta.toLowerCase().includes(q))) return false;
      return true;
    }).sort((a, b) => a.name.localeCompare(b.name));
  }, [items, types, field, lookingFor, search, listingsIdx]);

  const counts = useMemo(() => {
    const c = { org: 0, person: 0, event: 0 };
    filtered.forEach((it) => { c[it.kind === "org" ? "org" : it.kind]++; });
    return c;
  }, [filtered]);

  function select(it) {
    setActive(it.key);
    setDetail(it.kind === "event" ? { kind: "event", raw: it.raw, key: it.key } : { kind: it.kind === "org" ? "org" : "person", id: it.entityId, key: it.key });
  }
  function closeDetail() { setDetail(null); setActive(null); }

  return (
    <div style={{ position: "relative", height: "100%", background: "var(--paper)", display: "flex", flexDirection: "column", minHeight: 0 }}>
      {/* filter header */}
      <div style={{ flex: "0 0 auto", borderBottom: "1px solid var(--border)", background: "var(--surface)" }}>
        <FilterBar {...{ types, setTypes, field, setField, lookingFor, setLookingFor, search, setSearch, counts }} wide scopeLabel="across Munich" />
      </div>

      {/* results grid */}
      <div className="scroll" style={{ flex: 1, minHeight: 0 }}>
        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "20px 28px 90px" }}>
          {!results ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))", gap: 14 }}>
              {[...Array(9)].map((_, i) => <div key={i} className="skeleton" style={{ height: 92, borderRadius: 14 }} />)}
            </div>
          ) : filtered.length === 0 ? (
            <Empty icon="search" title="Nothing matches" sub="Loosen your filters or clear the search." />
          ) : (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(330px, 1fr))", gap: 14 }}>
              {filtered.map((it) => (
                <ResultCard key={it.key} it={it} active={active === it.key} onHover={() => {}} onClick={() => select(it)} flush />
              ))}
            </div>
          )}
        </div>
      </div>

      {/* detail drawer — same content as the map view */}
      {detail && (
        <>
          <div onClick={closeDetail} style={{ position: "absolute", inset: 0, background: "oklch(0.2 0.02 60 / 0.32)", zIndex: 30 }} />
          <div className="slide-in" style={{ position: "absolute", top: 0, right: 0, bottom: 0, width: 480, maxWidth: "92vw", background: "var(--surface)", display: "flex", flexDirection: "column", zIndex: 31, boxShadow: "-12px 0 50px oklch(0.3 0.02 60 / 0.18)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "12px 16px", borderBottom: "1px solid var(--border)" }}>
              <button className="btn btn-ghost btn-sm" onClick={closeDetail} style={{ paddingLeft: 6 }}><Icon name="arrowLeft" size={16} />Back</button>
              {detail.kind !== "event" && (
                <button className="btn btn-outline btn-sm" onClick={() => onOpenEntity(detail.kind, detail.id)}>Open full page<Icon name="chevron" size={14} /></button>
              )}
            </div>
            <div className="scroll" style={{ flex: 1, padding: "22px 22px 40px" }}>
              {detail.kind === "person" && <PersonDetail id={detail.id} onOpenEntity={onOpenEntity} embedded />}
              {detail.kind === "org" && <OrgDetail id={detail.id} onOpenEntity={onOpenEntity} embedded />}
              {detail.kind === "event" && <EventDrawer e={detail.raw} onOpenEntity={onOpenEntity} />}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ---- result card ---- */
function ResultCard({ it, active, onHover, onClick, flush }) {
  return (
    <button
      onMouseEnter={() => onHover(it.key)} onMouseLeave={() => onHover(null)}
      onClick={onClick}
      className="card"
      style={{ display: "flex", gap: 12, width: "100%", textAlign: "left", padding: 12, marginBottom: flush ? 0 : 10, cursor: "pointer",
        borderColor: active ? typeColor(it.type) : "var(--border)",
        boxShadow: active ? `0 0 0 2px color-mix(in oklch, ${typeColor(it.type)} 40%, transparent), var(--shadow)` : "var(--shadow-sm)",
        transition: "border-color .14s, box-shadow .14s, transform .1s", transform: active ? "translateY(-1px)" : "none" }}>
      <Avatar name={it.name} type={it.kind === "event" ? "event" : it.type} size={46} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 7, marginBottom: 2 }}>
          {it.kind === "org" ? <TypeBadge type={it.type} size="sm" />
            : it.kind === "event" ? <span className="badge" style={{ background: "color-mix(in oklch,var(--t-event) 12%, white)", color: "var(--t-event)" }}><Icon name="calendar" size={11} />Event</span>
            : <span className="badge" style={{ background: `color-mix(in oklch, ${typeColor(it.type)} 14%, white)`, color: `color-mix(in oklch, ${typeColor(it.type)} 74%, black)` }}><Icon name={(TYPE_META[it.type] || {}).icon || "user"} size={11} />{it.meta}</span>}
        </div>
        <div style={{ fontWeight: 700, fontSize: 15, letterSpacing: "-0.01em", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{it.name}</div>
        <div className="clamp-2" style={{ fontSize: 13, color: "var(--ink-3)", marginTop: 2, lineHeight: 1.4 }}>
          {it.kind === "event" ? it.meta : it.kind === "person" ? (it.available || it.sub) : it.sub}
        </div>
      </div>
    </button>
  );
}

/* ---- filter bar ---- */
function FilterBar({ types, setTypes, field, setField, lookingFor, setLookingFor, search, setSearch, counts, wide, scopeLabel }) {
  const toggle = (t) => { const n = new Set(types); n.has(t) ? n.delete(t) : n.add(t); setTypes(n); };
  const chips = ALL_TYPES.map((t) => [t, (TYPE_META[t] || {}).short]);
  const total = counts.org + counts.person + counts.event;
  const summary = `${total} result${total !== 1 ? "s" : ""} ${scopeLabel || "in view"} · ${counts.org} orgs · ${counts.person} people · ${counts.event} events`;

  if (wide) {
    return (
      <div style={{ maxWidth: 1180, margin: "0 auto", padding: "16px 28px 12px" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 12 }}>
          <div style={{ position: "relative", flex: 1, minWidth: 0 }}>
            <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-3)" }}><Icon name="search" size={16} /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people & organizations" className="field" style={{ paddingLeft: 36, borderRadius: 99 }} />
          </div>
          <div style={{ flex: "0 0 210px" }}><SelectField value={field} onChange={setField} placeholder="Any field" options={window.REF.INDUSTRIES} /></div>
          <div style={{ flex: "0 0 210px" }}><SelectField value={lookingFor} onChange={setLookingFor} placeholder="Searching for…" options={Object.keys(TARGET_META)} labels={TARGET_META} /></div>
          {(field || lookingFor || search) && <button className="btn btn-ghost btn-sm" onClick={() => { setField(""); setLookingFor(""); setSearch(""); }} style={{ padding: "8px 10px", flex: "0 0 auto" }}><Icon name="x" size={15} />Clear</button>}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", flex: 1 }}>
            {chips.map(([t, label]) => (
              <button key={t} onClick={() => toggle(t)} className={"chip" + (types.has(t) ? " on" : "")} style={{ padding: "5px 11px", fontSize: 12.5 }}>
                <span className="dot" style={{ background: typeColor(t) }} />{label}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 12, color: "var(--ink-3)", fontWeight: 600, fontFamily: "var(--font-mono)", letterSpacing: "0.02em", flex: "0 0 auto", whiteSpace: "nowrap" }}>{summary}</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: "14px 14px 10px", borderBottom: "1px solid var(--border)", background: "var(--surface)" }}>
      <div style={{ position: "relative", marginBottom: 10 }}>
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "var(--ink-3)" }}><Icon name="search" size={16} /></span>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search people & organizations" className="field" style={{ paddingLeft: 36, borderRadius: 99 }} />
      </div>
      <div style={{ display: "flex", gap: 7, overflowX: "auto", paddingBottom: 8, scrollbarWidth: "none" }}>
        {chips.map(([t, label]) => (
          <button key={t} onClick={() => toggle(t)} className={"chip" + (types.has(t) ? " on" : "")} style={{ flex: "0 0 auto", padding: "5px 11px", fontSize: 12.5 }}>
            <span className="dot" style={{ background: typeColor(t) }} />{label}
          </button>
        ))}
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 4 }}>
        <SelectField value={field} onChange={setField} placeholder="Any field" options={window.REF.INDUSTRIES} />
        <SelectField value={lookingFor} onChange={setLookingFor} placeholder="Searching for…" options={Object.keys(TARGET_META)} labels={TARGET_META} />
        {(field || lookingFor || search) && <button className="btn btn-ghost btn-sm" onClick={() => { setField(""); setLookingFor(""); setSearch(""); }} style={{ padding: "6px 8px" }}><Icon name="x" size={15} /></button>}
      </div>
      <div style={{ fontSize: 12, color: "var(--ink-3)", fontWeight: 600, marginTop: 9, fontFamily: "var(--font-mono)", letterSpacing: "0.02em" }}>
        {summary}
      </div>
    </div>
  );
}

function SelectField({ value, onChange, placeholder, options, labels }) {
  return (
    <div style={{ position: "relative", flex: 1 }}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="field" style={{ appearance: "none", paddingRight: 30, borderRadius: 99, fontSize: 13, fontWeight: 600, color: value ? "var(--ink)" : "var(--ink-3)", cursor: "pointer", padding: "9px 30px 9px 13px" }}>
        <option value="">{placeholder}</option>
        {options.map((o) => <option key={o} value={o}>{labels ? labels[o].label : o}</option>)}
      </select>
      <span style={{ position: "absolute", right: 10, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--ink-3)" }}><Icon name="chevronDown" size={15} /></span>
    </div>
  );
}

function Legend() {
  const groups = [["Organizations", ORG_TYPES], ["People", PERSON_ROLES], ["", ["event"]]];
  return (
    <div className="card" style={{ position: "absolute", bottom: 16, left: 16, zIndex: 500, padding: "11px 13px", borderRadius: 12, boxShadow: "var(--shadow)", maxWidth: 230 }}>
      <div className="eyebrow" style={{ marginBottom: 8 }}>On the map</div>
      <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
        {groups.map(([title, ts], gi) => (
          <div key={gi}>
            {title && <div className="mono" style={{ fontSize: 9.5, textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--ink-3)", marginBottom: 5 }}>{title}</div>}
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "5px 14px" }}>
              {ts.map((t) => (
                <div key={t} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 11.5, fontWeight: 600, color: "var(--ink-2)" }}>
                  <span style={{ width: 9, height: 9, borderRadius: 99, background: typeColor(t), flex: "0 0 auto" }} />
                  {(TYPE_META[t] || {}).short}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* deterministic roster pick so each event shows a stable "who's going" list */
function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }
function seededPick(arr, count, seed) {
  const a = arr.slice();
  let s = hashStr(seed) || 1;
  for (let i = a.length - 1; i > 0; i--) {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    const j = s % (i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, Math.min(count, a.length));
}

function PersonRow({ p, onClick, tag, you }) {
  return (
    <button onClick={onClick} className="card" style={{ display: "flex", gap: 12, alignItems: "center", padding: "10px 12px", textAlign: "left", cursor: "pointer", width: "100%" }}>
      <Avatar name={p.name} type={p.role_type} size={38} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 700, fontSize: 14, display: "flex", alignItems: "center", gap: 7 }}>
          {p.name}{you && <span className="badge" style={{ background: "var(--accent-soft)", color: "var(--accent-ink)", fontSize: 10.5, padding: "1px 7px" }}>You</span>}
        </div>
        <div style={{ fontSize: 12.5, color: "var(--ink-3)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tag || p.activity || (window.ROLE_LABEL || {})[p.role_type] || "Member"}</div>
      </div>
      <Icon name="chevron" size={16} style={{ color: "var(--ink-3)" }} />
    </button>
  );
}

function EventDrawer({ e, onOpenEntity }) {
  const [host, setHost] = useState(null);
  const [pool, setPool] = useState(null);
  const [going, setGoing] = useState(() => window.DB.isGoing(e.id));
  const me = window.DB.state.profile;
  const open = onOpenEntity || (() => {});

  useEffect(() => { let live = true; window.DB.getProfileFull(e.host_id).then((d) => live && setHost(d)); return () => { live = false; }; }, [e.host_id]);
  useEffect(() => { let live = true; window.DB.listProfiles().then((d) => live && setPool(d)); return () => { live = false; }; }, []);

  const baseAttendees = useMemo(() => {
    if (!pool) return null;
    const others = pool.filter((p) => p.id !== e.host_id && (!me || p.id !== me.id));
    return seededPick(others, 4 + (hashStr(e.id) % 6), e.id);
  }, [pool, e.id, e.host_id]);

  const attendees = useMemo(() => {
    if (!baseAttendees) return null;
    return going && me ? [{ ...me, _you: true }, ...baseAttendees] : baseAttendees;
  }, [baseAttendees, going, me]);

  function toggle() { setGoing(window.DB.toggleRSVP(e.id)); }

  return (
    <div className="fade-up">
      <span className="badge" style={{ background: "color-mix(in oklch,var(--t-event) 12%, white)", color: "var(--t-event)" }}><Icon name="calendar" size={12} />Event</span>
      <h2 style={{ fontSize: 24, marginTop: 12, letterSpacing: "-0.03em" }}>{e.title}</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 16 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, color: "var(--ink-2)" }}><Icon name="clock" size={17} style={{ color: "var(--accent)" }} />{fmtEvent(e.starts_at)}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 14, fontWeight: 600, color: "var(--ink-2)" }}><Icon name="pinIcon" size={17} style={{ color: "var(--accent)" }} />{e._hub || "Munich"} · {e.lat.toFixed(3)}, {e.lng.toFixed(3)}</div>
      </div>
      {e.description && <p style={{ marginTop: 18, fontSize: 15, lineHeight: 1.55, color: "var(--ink-2)" }}>{e.description}</p>}

      <button className="btn btn-primary" onClick={toggle} style={{ marginTop: 20, width: "100%", justifyContent: "center", background: going ? "var(--accent-deep)" : undefined }}>
        <Icon name={going ? "check" : "plus"} size={16} />{going ? "You're going" : "I'm going"}
      </button>

      <SectionTitle>Organizer</SectionTitle>
      {host ? <PersonRow p={host} tag="Host" onClick={() => open("person", host.id)} /> : <div className="skeleton" style={{ height: 58, borderRadius: 14 }} />}

      <SectionTitle count={attendees ? attendees.length : null}>Who's going</SectionTitle>
      {!attendees ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>{[...Array(4)].map((_, i) => <div key={i} className="skeleton" style={{ height: 58, borderRadius: 14 }} />)}</div>
      ) : attendees.length === 0 ? (
        <Empty icon="users" title="No one yet" sub="Be the first to RSVP." />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {attendees.map((p) => <PersonRow key={p.id} p={p} you={p._you} onClick={() => open("person", p.id)} />)}
        </div>
      )}
    </div>
  );
}

Object.assign(window, { MapView, BrowseView, EventDrawer, fmtEvent, MUNICH, ORG_TYPES, PERSON_ROLES, ALL_TYPES });
