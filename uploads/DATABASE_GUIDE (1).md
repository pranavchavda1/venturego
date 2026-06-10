# Database Guide — Co-founder / Startup Networking Platform

This document describes the Supabase (Postgres) backend and how a front-end client should connect to it and query it. It is written to be handed directly to a developer or AI building the front end.

> **Document version:** 1.0 &nbsp;|&nbsp; **Schema:** v5 &nbsp;|&nbsp; **Last updated:** 2026-05-31
> *This guide must stay in sync with `schema.sql`. If the schema changes, update the tables in section 3, the RLS notes in section 4, and bump the version above.*

Stack: Supabase (Postgres + Auth + auto-generated API) accessed from the browser via the `@supabase/supabase-js` client. There is no custom backend server — the front end talks to Supabase directly, and Row-Level Security (RLS) enforces access rules in the database.

---

## 1. Connecting

### Install the client

```bash
npm install @supabase/supabase-js
```

### Initialize (one shared instance)

```js
// lib/supabase.js
import { createClient } from '@supabase/supabase-js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL       // e.g. https://xxxx.supabase.co
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabase = createClient(supabaseUrl, supabaseAnonKey)
```

Both values come from the Supabase dashboard under Project Settings → API. The `anon` key is safe to ship in the browser; RLS is what actually protects the data, not key secrecy. Never put the `service_role` key in front-end code.

### Auth model (read this before querying)

- Every user is a row in Supabase's built-in `auth.users` table.
- Our `profiles` table has `id` = the same UUID as the auth user (1:1). A profile only exists after the auth user signs up.
- Almost all RLS policies require the request to be **authenticated**. An unauthenticated (logged-out) client will get empty results from most tables. Always sign in first.

```js
// Sign up
await supabase.auth.signUp({ email, password })

// Sign in
await supabase.auth.signInWithPassword({ email, password })

// Current user
const { data: { user } } = await supabase.auth.getUser()

// Sign out
await supabase.auth.signOut()
```

After sign-up you must create the matching `profiles` row yourself (see §6).

Demo data note: if the seed file was loaded, every demo user logs in with password `password123` (emails like `founder0@demo.test`, `investor3@demo.test`).

---

## 2. Core design pattern (important)

Two entities use **class-table inheritance**: a thin parent table holds common fields, and child tables hold subtype-specific fields. The child shares the parent's id (`PK` and `FK` at once). This avoids empty columns.

- A person = one `profiles` row. If they're a founder/student, they also have one `founder_details` row.
- An organization = one `organizations` row. Its `type` decides which child it has:
  - `startup` → one `startup_details` row
  - `vc` or `angel` → one `investor_details` row
  - `support_infra`, `service_provider`, `mentor` → **no child table** (parent fields are enough)

Consequences for the front end:
- To show a startup fully, you join `organizations` + `startup_details`.
- Creating a startup or investor is a **two-step insert** (parent first, then child) — see §6.
- An investor *person* has no person-level child table; their investing data lives on the firm they're linked to via `memberships`.

---

## 3. Schema reference

UUIDs are primary keys everywhere. `created_at` is `timestamptz default now()` on every table (omitted below for brevity). Arrays are Postgres `text[]`.

### profiles — one row per human user
| column | type | notes |
|---|---|---|
| id | uuid | PK, = `auth.users.id` |
| name | text | required |
| email | text | required |
| linkedin_url | text | optional |
| bio | text | optional |
| role_type | text | `founder` or `investor` |

### founder_details — subtype of profiles (founders/students)
| column | type | notes |
|---|---|---|
| profile_id | uuid | PK + FK → profiles.id |
| skills | text[] | the person's own skills |

### organizations — parent for all org types
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| type | text | `startup` \| `vc` \| `angel` \| `support_infra` \| `service_provider` \| `mentor` |
| name | text | required |
| description | text | optional |
| website | text | optional |
| lat | double precision | optional, for map |
| lng | double precision | optional, for map |
| created_by | uuid | FK → profiles.id |

### startup_details — subtype of organizations (type = startup)
| column | type | notes |
|---|---|---|
| org_id | uuid | PK + FK → organizations.id |
| industry | text | |
| niche | text | |
| stage | text | `idea` \| `pre-seed` \| `seed` \| `series-a` \| `growth` |
| founded_year | int | |
| team_size | int | |

### investor_details — subtype of organizations (type = vc or angel)
| column | type | notes |
|---|---|---|
| org_id | uuid | PK + FK → organizations.id |
| invest_focus | text | sector/thesis |
| stage_focus | text | e.g. pre-seed, seed |
| check_size | numeric | typical ticket |
| aum | numeric | VCs mainly; null for angels |

### memberships — people ↔ orgs (many-to-many)
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| org_id | uuid | FK → organizations.id |
| role | text | e.g. Founder, Partner, Angel, Mentor |

Unique on (profile_id, org_id). An angel or mentor firm is just an org with one membership.

### listings — the "looking for" engine (one row per thing sought)
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| owner_profile_id | uuid | FK → profiles.id, nullable |
| owner_org_id | uuid | FK → organizations.id, nullable |
| target_type | text | `cofounder` \| `hire` \| `investor` \| `support` \| `startup` |
| field | text | optional sector filter, e.g. `fintech` |
| skills | text[] | for cofounder/hire listings: skills wanted |
| description | text | free text |

Exactly one of `owner_profile_id` / `owner_org_id` is set (DB-enforced). Multiple distinct roles sought = multiple rows.

### map_pins — non-event map markers
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| pin_type | text | `office` (org) or `availability` (person) |
| profile_id | uuid | FK → profiles.id, set for availability |
| org_id | uuid | FK → organizations.id, set for office |
| lat | double precision | required |
| lng | double precision | required |
| label | text | e.g. "Garching library" |
| available_at | text | free-text availability for MVP |

Exactly one of profile_id / org_id is set, matching pin_type (DB-enforced).

### events — meetups on the map
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| host_id | uuid | FK → profiles.id |
| title | text | required |
| description | text | |
| starts_at | timestamptz | required |
| lat | double precision | required |
| lng | double precision | required |

### connections — person-to-person connect requests (mutual)
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| from_user | uuid | FK → profiles.id |
| to_user | uuid | FK → profiles.id |
| status | text | `pending` \| `accepted` \| `declined` |

Unique on (from_user, to_user).

### Relationships at a glance
- profiles 1—0..1 founder_details
- organizations 1—0..1 startup_details *(startups)*
- organizations 1—0..1 investor_details *(vc/angel)*
- profiles N—N organizations *(via memberships)*
- profiles/organizations 1—N listings *(polymorphic owner)*
- profiles/organizations 1—N map_pins *(polymorphic owner)*
- profiles 1—N events *(host)*
- profiles N—N profiles *(via connections)*

---

## 4. Row-Level Security — what the client can do

RLS is ON for every table. General rules:

- **Read:** any authenticated user can read `profiles`, `founder_details`, `organizations`, `startup_details`, `investor_details`, `memberships`, `listings`, `map_pins`, `events`. (It's a discovery app — browsing is open to logged-in users.) `connections` are readable only by the two people involved.
- **Write your own person data:** you can insert/update a `profiles` row only where `id = your uid`, and `founder_details` only where `profile_id = your uid`.
- **Write org data:** you can create an org where `created_by = your uid`. You can update an org, or write its `startup_details` / `investor_details`, only if you are a **member** of that org (have a `memberships` row).
- **Listings / map pins:** you can write a listing or pin you own (your profile, or an org you're a member of). Availability pins must be your own; office pins require org membership.
- **Events:** you can create/edit/delete events where `host_id = your uid`.
- **Connections:** you send as `from_user = your uid`; the recipient (`to_user`) updates the status to accept/decline.

Practical implication: **if a write returns a permission error or a read returns `[]` unexpectedly, the user is probably not authenticated, or not a member of the org they're trying to act on.** That's RLS working, not a bug.

---

## 5. Reading data (supabase-js patterns)

The client builds queries fluently; `.select()` can pull joined child/related tables by name.

### A person with their founder details
```js
const { data, error } = await supabase
  .from('profiles')
  .select('*, founder_details(*)')
  .eq('id', userId)
  .single()
```

### An organization fully hydrated (parent + the right child)
You can request both children; the non-matching one comes back null.
```js
const { data } = await supabase
  .from('organizations')
  .select('*, startup_details(*), investor_details(*)')
  .eq('id', orgId)
  .single()
// data.type === 'startup'  -> data.startup_details is populated, investor_details null
// data.type === 'vc'|'angel' -> investor_details populated, startup_details null
```

### List all startups for a directory/grid
```js
const { data } = await supabase
  .from('organizations')
  .select('id, name, description, lat, lng, startup_details(industry, stage, team_size)')
  .eq('type', 'startup')
```

### Map query (Airbnb-style: pins within the visible bounds)
The map view should fetch only what's inside the current viewport. Filter by lat/lng range.
```js
async function fetchMap({ minLat, maxLat, minLng, maxLng }) {
  const inBounds = q => q
    .gte('lat', minLat).lte('lat', maxLat)
    .gte('lng', minLng).lte('lng', maxLng)

  const [orgs, pins, events] = await Promise.all([
    inBounds(supabase.from('organizations').select('id, name, type, lat, lng')),
    inBounds(supabase.from('map_pins').select('*')),
    inBounds(supabase.from('events').select('*')),
  ])
  return { orgs: orgs.data, pins: pins.data, events: events.data }
}
```
The right-hand list panel renders from the same data.

### People who work at an org (for the org profile page)
```js
const { data } = await supabase
  .from('memberships')
  .select('role, profiles(id, name, linkedin_url, bio)')
  .eq('org_id', orgId)
```

### Listings, and how matching works
A listing's `target_type` tells you which table to search for matches.
```js
// All open listings (e.g. a feed)
const { data: listings } = await supabase
  .from('listings')
  .select('*, profiles(name), organizations(name, type)')

// Match a "startup-seeking" listing -> find startups in that field
async function matchStartups(field) {
  const { data } = await supabase
    .from('organizations')
    .select('id, name, startup_details(industry, stage)')
    .eq('type', 'startup')
    .eq('startup_details.industry', field)
  return data
}
```
`field` and `industry` are free text in the MVP — keep both sides choosing from the same dropdown options so matches line up.

---

## 6. Writing data (supabase-js patterns)

### Create the profile right after sign-up
```js
const { data: { user } } = await supabase.auth.getUser()
await supabase.from('profiles').insert({
  id: user.id, name, email: user.email, role_type: 'founder'
})
// founders also:
await supabase.from('founder_details').insert({ profile_id: user.id, skills })
```

### Create an organization (two-step: parent then child)
Insert the parent, read back its `id`, then insert the child and a membership.
```js
async function createStartup({ name, description, website, lat, lng, industry, niche, stage }) {
  const { data: { user } } = await supabase.auth.getUser()

  const { data: org, error } = await supabase
    .from('organizations')
    .insert({ type: 'startup', name, description, website, lat, lng, created_by: user.id })
    .select()
    .single()
  if (error) throw error

  await supabase.from('startup_details').insert({
    org_id: org.id, industry, niche, stage
  })
  await supabase.from('memberships').insert({
    profile_id: user.id, org_id: org.id, role: 'Founder'
  })
  return org
}
```
The same shape works for `vc` / `angel` (insert `investor_details` instead) and for `support_infra` / `service_provider` / `mentor` (no child row — just org + membership).

Note: these are separate calls, not a single transaction. If the child insert fails, delete the org you just created, or move the whole operation into a Postgres function (RPC) for atomicity. For an MVP the back-to-back calls are fine.

### Post a listing
```js
// A founder seeking a technical co-founder
await supabase.from('listings').insert({
  owner_profile_id: user.id, target_type: 'cofounder',
  field: 'industrial AI', skills: ['Python', 'ML'],
  description: 'Need a CTO'
})
// A startup (org) hiring — owner is the org, not the person
await supabase.from('listings').insert({
  owner_org_id: orgId, target_type: 'hire',
  skills: ['Go'], description: 'Senior backend engineer'
})
```
Set exactly one owner field; setting both (or neither) violates a DB check.

### Add a map pin
```js
// Personal availability
await supabase.from('map_pins').insert({
  pin_type: 'availability', profile_id: user.id,
  lat, lng, label: 'Garching library', available_at: 'Tue & Thu afternoons'
})
// Org office (requires membership)
await supabase.from('map_pins').insert({
  pin_type: 'office', org_id: orgId, lat, lng, label: 'HQ'
})
```

### Connections (request → accept)
```js
// Send
await supabase.from('connections').insert({ from_user: user.id, to_user: otherId })
// Accept (only the recipient can)
await supabase.from('connections').update({ status: 'accepted' }).eq('id', connId)
```

---

## 7. Realtime (optional, for live updates)

If Realtime is enabled on a table in the dashboard, subscribe to changes — useful for connection requests or live event updates.
```js
const channel = supabase
  .channel('connections')
  .on('postgres_changes',
    { event: '*', schema: 'public', table: 'connections', filter: `to_user=eq.${user.id}` },
    payload => { /* update UI */ })
  .subscribe()
// later: supabase.removeChannel(channel)
```

---

## 8. Gotchas checklist for the front end

- Sign in before querying; most tables return `[]` to anonymous clients by design.
- After sign-up, create the `profiles` row (and `founder_details` for founders) — nothing else works until the profile exists.
- Creating startups/investors is two inserts (parent + child). Other org types are one insert + membership.
- `listings` and `map_pins` have a polymorphic owner: set exactly one of the two FK columns.
- An org's child data may be null in a combined select — branch on `organizations.type`.
- Org edits and office pins require the user to be a member of that org.
- `field` / `industry` are free text; use shared dropdown values so matching works.
- Coordinates are plain lat/lng floats; filter the map by a bounding box (range queries), not radius.
