/* ============================================================
   VentureGo — shared UI components & type system
   Exposes components on window for the babel-scoped feature files.
   ============================================================ */
const { useState, useEffect, useRef, useMemo, useCallback } = React;

/* ---------- icon set (24x24, stroke=currentColor) ---------- */
const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3"/>',
  filter: '<path d="M3 5h18M6 12h12M10 19h4"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  chevron: '<path d="M9 6l6 6-6 6"/>',
  chevronDown: '<path d="M6 9l6 6 6-6"/>',
  arrowLeft: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
  map: '<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Z"/><path d="M9 4v14M15 6v14"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  link: '<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  calendar: '<rect x="3" y="4.5" width="18" height="17" rx="2.5"/><path d="M3 9h18M8 2.5v4M16 2.5v4"/>',
  pinIcon: '<path d="M12 21s7-6.3 7-12a7 7 0 1 0-14 0c0 5.7 7 12 7 12Z"/><circle cx="12" cy="9" r="2.5"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 21a6.5 6.5 0 0 1 13 0"/><path d="M16 5.5a3.5 3.5 0 0 1 0 7M22 21a6 6 0 0 0-5-6"/>',
  zap: '<path d="M13 2 4 14h6l-1 8 9-12h-6l1-8Z"/>',
  bank: '<path d="M3 10h18M5 10v9M19 10v9M9 10v9M15 10v9M3 21h18M12 3 3 8h18Z"/>',
  spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5 13 13l-4.5 2.5L11 11Z"/>',
  briefcase: '<rect x="3" y="7.5" width="18" height="12" rx="2"/><path d="M8 7.5V6a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v1.5M3 13h18"/>',
  coffee: '<path d="M4 9h13v4a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Z"/><path d="M17 10h2.5a2.5 2.5 0 0 1 0 5H17M6 2v2.5M10 2v2.5M14 2v2.5"/>',
  flag: '<path d="M5 21V4M5 4h12l-2 4 2 4H5"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.5 2.5 15 0 18M12 3c-2.5 2.5-2.5 15 0 18"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4Z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1.5"/><path d="M9 7h2M13 7h2M9 11h2M13 11h2M9 15h2M13 15h2M10 21v-3h4v3"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  heart: '<path d="M12 20s-7-4.5-9.5-9A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9.5 5c-2.5 4.5-9.5 9-9.5 9Z"/>',
};
function Icon({ name, size = 18, stroke = 2, style, className }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      className={className} style={style}
      dangerouslySetInnerHTML={{ __html: ICON_PATHS[name] || "" }} />
  );
}

/* ---------- participant type system ---------- */
const TYPE_META = {
  // organizations
  startup:          { label: "Startup",          short: "Startup", v: "--t-startup", icon: "zap",       group: "org" },
  vc:               { label: "VC fund",           short: "VC",      v: "--t-vc",      icon: "bank",      group: "org" },
  support_infra:    { label: "Support / infra",   short: "Support", v: "--t-support", icon: "compass",   group: "org" },
  // people (profiles.role_type)
  founder:          { label: "Founder",           short: "Founder", v: "--t-founder", icon: "zap",       group: "person" },
  investor:         { label: "Angel investor",    short: "Angel",   v: "--t-investor",icon: "spark",     group: "person" },
  mentor:           { label: "Mentor",            short: "Mentor",  v: "--t-mentor",  icon: "flag",      group: "person" },
  service_provider: { label: "Service provider",  short: "Service", v: "--t-service", icon: "briefcase", group: "person" },
  member:           { label: "Member",            short: "Member",  v: "--t-member",  icon: "user",      group: "person" },
  // legacy alias + events
  person:           { label: "Person",            short: "Person",  v: "--t-founder", icon: "coffee",    group: "person" },
  event:            { label: "Event",             short: "Event",   v: "--t-event",   icon: "calendar",  group: "event" },
};
const ROLE_LABEL = { founder: "Founder", investor: "Angel investor", mentor: "Mentor", service_provider: "Service provider", member: "Member" };
const TARGET_META = {
  cofounder: { label: "Co-founder" },
  hire:      { label: "Hire" },
  investor:  { label: "Investor" },
  support:   { label: "Support" },
  startup:   { label: "Startup" },
};
const typeColor = (t) => `var(${(TYPE_META[t] || TYPE_META.startup).v})`;

/* ---------- avatar ---------- */
function Avatar({ name = "?", size = 40, type, style }) {
  const initials = name.replace(/\(.*?\)/g, "").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  const hues = [156, 256, 305, 70, 215, 28, 350];
  const h = hues[(name.charCodeAt(0) + (name.charCodeAt(1) || 0)) % hues.length];
  return (
    <div style={{
      width: size, height: size, borderRadius: "50%", flex: "0 0 auto",
      background: type ? `color-mix(in oklch, ${typeColor(type)} 18%, white)` : `oklch(0.92 0.05 ${h})`,
      color: type ? typeColor(type) : `oklch(0.42 0.11 ${h})`,
      display: "flex", alignItems: "center", justifyContent: "center",
      fontWeight: 700, fontSize: size * 0.36, letterSpacing: "-0.02em",
      border: "1px solid var(--border)", ...style,
    }}>{initials}</div>
  );
}

/* ---------- type badge ---------- */
function TypeBadge({ type, size = "md" }) {
  const m = TYPE_META[type] || TYPE_META.startup;
  const sm = size === "sm";
  return (
    <span className="badge" style={{
      background: `color-mix(in oklch, ${typeColor(type)} 13%, white)`,
      color: `color-mix(in oklch, ${typeColor(type)} 78%, black)`,
      fontSize: sm ? 10.5 : 11.5, padding: sm ? "2px 7px" : "3px 9px",
    }}>
      <Icon name={m.icon} size={sm ? 11 : 13} stroke={2.2} />
      {m.short}
    </span>
  );
}

/* ---------- leaflet pin html (plain string for divIcon) ---------- */
function makePinHTML(type, opts = {}) {
  const m = TYPE_META[type] || TYPE_META.startup;
  const cls = ["vg-pin", opts.active ? "active" : "", opts.dim ? "dim" : ""].join(" ");
  const glyph = `<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[m.icon]}</svg>`;
  return `<div class="${cls}" style="color:${typeColor(type)}">
    <svg viewBox="0 0 30 34">
      <path d="M15 1.5C8.4 1.5 3 6.7 3 13.1 3 21 15 32.5 15 32.5S27 21 27 13.1C27 6.7 21.6 1.5 15 1.5Z"
        fill="${typeColor(type)}" stroke="#fff" stroke-width="1.6"/>
    </svg>
    <span class="glyph" style="width:14px;height:14px;top:5px">${glyph}</span>
  </div>`;
}

/* ---------- small atoms ---------- */
function Empty({ icon = "search", title, sub }) {
  return (
    <div style={{ textAlign: "center", padding: "48px 24px", color: "var(--ink-3)" }}>
      <div style={{ width: 52, height: 52, borderRadius: 16, background: "var(--surface-2)", display: "inline-flex", alignItems: "center", justifyContent: "center", color: "var(--ink-3)", marginBottom: 14 }}>
        <Icon name={icon} size={24} />
      </div>
      <div style={{ fontWeight: 700, color: "var(--ink-2)", fontSize: 15 }}>{title}</div>
      {sub && <div style={{ fontSize: 13.5, marginTop: 4 }}>{sub}</div>}
    </div>
  );
}
function Spinner({ size = 18 }) {
  return <svg className="spin" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M21 12a9 9 0 1 1-6.2-8.5" /></svg>;
}
function Modal({ children, onClose, width = 540 }) {
  useEffect(() => {
    const h = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h); return () => window.removeEventListener("keydown", h);
  }, [onClose]);
  return (
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 4000, background: "oklch(0.2 0.02 60 / 0.35)", backdropFilter: "blur(3px)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div className="card fade-up" onClick={(e) => e.stopPropagation()} style={{ width, maxWidth: "100%", maxHeight: "88vh", overfl: "auto", boxShadow: "var(--shadow-lg)", borderRadius: "var(--radius-lg)" }}>
        {children}
      </div>
    </div>
  );
}

Object.assign(window, { Icon, ICON_PATHS, TYPE_META, ROLE_LABEL, TARGET_META, typeColor, Avatar, TypeBadge, makePinHTML, Empty, Spinner, Modal,
  useState, useEffect, useRef, useMemo, useCallback });
