/* ============================================================
   VentureGo — data layer (LIVE, guide v2.0 / schema v9)
   Talks to Supabase directly. No demo dataset, no fallback.
   - Auth: signUp (email-confirmation aware), signIn, session restore.
   - Profiles are created once the user has a session (RLS-safe):
     immediately if confirmation is off, otherwise on first sign-in
     after they confirm (payload stashed locally so nothing is re-typed).
   - All reads/writes are real, per §6 of the DATABASE_GUIDE.
   ============================================================ */
(function () {
  const SUPABASE_URL = "https://conboocfgpmirsbpoquq.supabase.co";
  const SUPABASE_ANON_KEY = "sb_publishable_h8S-ak72dDf7dvlsS_eqLg_6g7F8lew";
  const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  window.sb = sb;

  const one = (x) => (Array.isArray(x) ? x[0] || null : x || null);
  const PENDING_KEY = "vg_pending_profile"; // stash signup payload until session exists

  const PERSON_CHILD = {
    founder: "founder_details",
    investor: "investor_profile_details",
    mentor: "mentor_profile_details",
    service_provider: "service_provider_profile_details",
  };
  const PERSON_SELECT = "*, founder_details(*), investor_profile_details(*), mentor_profile_details(*), service_provider_profile_details(*)";

  const state = { user: null, profile: null, connections: [] };

  function hydratePersonRow(data) {
    if (!data) return null;
    return {
      ...data,
      founder_details: one(data.founder_details),
      investor_profile_details: one(data.investor_profile_details),
      mentor_profile_details: one(data.mentor_profile_details),
      service_provider_profile_details: one(data.service_provider_profile_details),
    };
  }

  // ---- pending payload stash (survives the email round-trip) ----
  function stashPending(payload) { try { localStorage.setItem(PENDING_KEY, JSON.stringify(payload)); } catch (e) {} }
  function readPending(email) {
    try {
      const p = JSON.parse(localStorage.getItem(PENDING_KEY) || "null");
      return p && (!email || p.email === email) ? p : null;
    } catch (e) { return null; }
  }
  function clearPending() { try { localStorage.removeItem(PENDING_KEY); } catch (e) {} }

  // ---- write a profile (+ role child) for the signed-in user ----
  async function insertProfile(payload) {
    const uid = state.user.id;
    const { error } = await sb.from("profiles").insert({
      id: uid, name: payload.name, email: state.user.email,
      role_type: payload.role_type, activity: payload.activity || null,
      workplace: payload.workplace || null, bio: payload.bio || null,
      linkedin_url: payload.linkedin_url || null,
    });
    if (error) return { error: error.message };
    const child = PERSON_CHILD[payload.role_type];
    if (child === "founder_details") await sb.from(child).insert({ profile_id: uid, skills: payload.skills || [] });
    else if (child === "investor_profile_details") await sb.from(child).insert({ profile_id: uid, invest_focus: payload.invest_focus || null, stage_focus: payload.stage_focus || null, check_size: payload.check_size || null });
    else if (child === "mentor_profile_details") await sb.from(child).insert({ profile_id: uid, expertise: payload.expertise || null });
    else if (child === "service_provider_profile_details") await sb.from(child).insert({ profile_id: uid, service_type: payload.service_type || null, specialty: payload.specialty || null });
    clearPending();
    await hydrateProfile();
    return { ok: true };
  }

  async function hydrateProfile() {
    if (!state.user) { state.profile = null; return null; }
    const { data } = await sb.from("profiles").select(PERSON_SELECT).eq("id", state.user.id).single();
    state.profile = hydratePersonRow(data);
    return state.profile;
  }

  async function loadConnections() {
    if (!state.user) { state.connections = []; return []; }
    const { data } = await sb.from("connections").select("*");
    state.connections = data || [];
    return state.connections;
  }

  // ---- bootstrap: if we have a session, get user + profile ----
  async function restoreSession() {
    const { data } = await sb.auth.getSession();
    const session = data?.session;
    if (!session) return { authed: false };
    state.user = { id: session.user.id, email: session.user.email };
    await hydrateProfile();
    // confirmed user without a profile yet → finish creating it
    if (!state.profile) {
      const pending = readPending(state.user.email);
      if (pending) { await insertProfile(pending); }
    }
    await loadConnections();
    return { authed: true, needsProfile: !state.profile };
  }

  // -------- auth --------
  async function signIn(email, password) {
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) return { error: error.message };
    state.user = { id: data.user.id, email: data.user.email };
    await hydrateProfile();
    if (!state.profile) {
      const pending = readPending(email);
      if (pending) await insertProfile(pending);
    }
    await loadConnections();
    return { ok: true, needsProfile: !state.profile };
  }

  async function signUp(payload) {
    const { email, password } = payload;
    const { data, error } = await sb.auth.signUp({ email, password });
    if (error) return { error: error.message };
    // stash the rest of the profile so we can create it once a session exists
    stashPending({ ...payload, password: undefined });
    if (data.session) {
      // confirmation disabled → we have a session now, create the profile
      state.user = { id: data.user.id, email: data.user.email };
      const res = await insertProfile(payload);
      if (res.error) return { error: res.error };
      await loadConnections();
      return { ok: true, authed: true };
    }
    // confirmation required → user must verify their email, then sign in
    return { ok: true, needsConfirm: true, email };
  }

  async function signOut() {
    try { await sb.auth.signOut(); } catch (e) {}
    state.user = null; state.profile = null; state.connections = [];
  }

  // -------- map (bounding box) --------
  async function fetchMap(bounds) {
    const inB = (q) => q.gte("lat", bounds.minLat).lte("lat", bounds.maxLat).gte("lng", bounds.minLng).lte("lng", bounds.maxLng);
    const [orgs, pins, events] = await Promise.all([
      inB(sb.from("organizations").select("id, name, type, description, lat, lng, website, startup_details(industry, stage, team_size), investor_details(invest_focus, stage_focus, check_size)")),
      inB(sb.from("map_pins").select("*, profiles(id, name, bio, role_type, activity, workplace), organizations(id, name, type)")),
      inB(sb.from("events").select("*, profiles(name)")),
    ]);
    return {
      orgs: (orgs.data || []).map((o) => ({ ...o, startup_details: one(o.startup_details), investor_details: one(o.investor_details) })),
      pins: pins.data || [],
      events: events.data || [],
    };
  }

  // -------- profile / org detail --------
  async function getProfileFull(id) {
    const { data } = await sb.from("profiles").select(PERSON_SELECT).eq("id", id).single();
    const mem = await sb.from("memberships").select("role, organizations(id, name, type, description, lat, lng)").eq("profile_id", id);
    return { ...hydratePersonRow(data), memberships: mem.data || [] };
  }

  async function getOrgFull(id) {
    const { data } = await sb.from("organizations").select("*, startup_details(*), investor_details(*)").eq("id", id).single();
    const mem = await sb.from("memberships").select("role, profiles(id, name, linkedin_url, bio, role_type, activity, workplace)").eq("org_id", id);
    return { ...data, startup_details: one(data?.startup_details), investor_details: one(data?.investor_details), members: mem.data || [] };
  }

  // -------- listings (split tables, unified for UI) --------
  async function getListings() {
    const [pl, ol] = await Promise.all([
      sb.from("profile_listings").select("*, profiles(id, name, role_type, bio, activity)").eq("is_active", true),
      sb.from("org_listings").select("*, organizations(id, name, type)").eq("is_active", true),
    ]);
    const a = (pl.data || []).map((l) => ({ ...l, owner_profile_id: l.profile_id, owner_org_id: null, organizations: null }));
    const b = (ol.data || []).map((l) => ({ ...l, owner_org_id: l.org_id, owner_profile_id: null, profiles: null }));
    return [...a, ...b].sort((x, y) => new Date(y.created_at || 0) - new Date(x.created_at || 0));
  }

  async function postListing(payload) {
    if (payload.asOrgId) {
      const row = { org_id: payload.asOrgId, created_by: state.user.id, target_type: payload.target_type, field: payload.field || null, skills: payload.skills || [], description: payload.description, is_active: true };
      const { data, error } = await sb.from("org_listings").insert(row).select().single();
      if (error) return { error: error.message };
      return data;
    }
    const row = { profile_id: state.user.id, target_type: payload.target_type, field: payload.field || null, skills: payload.skills || [], description: payload.description, is_active: true };
    const { data, error } = await sb.from("profile_listings").insert(row).select().single();
    if (error) return { error: error.message };
    return data;
  }

  // -------- events --------
  async function getEvents() {
    const { data } = await sb.from("events").select("*, profiles(name)").order("starts_at", { ascending: true });
    return data || [];
  }

  // lightweight roster of real people (for event attendee lists, etc.)
  async function listProfiles(limit = 80) {
    const { data } = await sb.from("profiles").select("id, name, role_type, activity, workplace, bio").limit(limit);
    return data || [];
  }

  // RSVPs — no attendee table in the schema, so the current user's
  // own "going" state is persisted locally and merged into the roster.
  const RSVP_KEY = "vg_rsvps";
  function getRSVPs() { try { return JSON.parse(localStorage.getItem(RSVP_KEY) || "[]"); } catch (e) { return []; } }
  function isGoing(eventId) { return getRSVPs().includes(eventId); }
  function toggleRSVP(eventId) {
    const s = new Set(getRSVPs());
    s.has(eventId) ? s.delete(eventId) : s.add(eventId);
    try { localStorage.setItem(RSVP_KEY, JSON.stringify([...s])); } catch (e) {}
    return s.has(eventId);
  }

  async function createEvent(payload) {
    const row = { host_id: state.user.id, title: payload.title, description: payload.description, starts_at: payload.starts_at, lat: payload.lat, lng: payload.lng };
    const { data, error } = await sb.from("events").insert(row).select().single();
    if (error) return { error: error.message };
    return { ...data, _hub: payload._hub };
  }

  // -------- connections --------
  async function getConnections() {
    await loadConnections();
    const out = [];
    for (const c of state.connections) {
      const otherId = c.from_user === state.user.id ? c.to_user : c.from_user;
      const { data: pr } = await sb.from("profiles").select("id, name, role_type, bio, activity").eq("id", otherId).single();
      out.push({ ...c, other: pr, direction: c.from_user === state.user.id ? "out" : "in" });
    }
    return out;
  }

  async function sendConnect(toId) {
    const me = state.user.id;
    if (state.connections.find((c) => (c.from_user === me && c.to_user === toId) || (c.from_user === toId && c.to_user === me))) return { already: true };
    const { data, error } = await sb.from("connections").insert({ from_user: me, to_user: toId }).select().single();
    if (error) return { error: error.message };
    state.connections.push(data);
    return { ok: true };
  }

  async function respondConnect(connId, status) {
    const { error } = await sb.from("connections").update({ status }).eq("id", connId);
    if (error) return { error: error.message };
    const c = state.connections.find((x) => x.id === connId);
    if (c) c.status = status;
    return { ok: true };
  }

  function connectionState(otherId) {
    const me = state.user?.id;
    const c = state.connections.find((x) => (x.from_user === me && x.to_user === otherId) || (x.from_user === otherId && x.to_user === me));
    if (!c) return { status: "none" };
    return { status: c.status, direction: c.from_user === me ? "out" : "in", id: c.id };
  }

  window.DB = {
    state, sb,
    restoreSession, signIn, signUp, signOut, insertProfile, hydrateProfile,
    fetchMap, getProfileFull, getOrgFull,
    getListings, postListing,
    getEvents, createEvent,
    listProfiles, isGoing, toggleRSVP,
    getConnections, sendConnect, respondConnect, connectionState,
  };
})();
