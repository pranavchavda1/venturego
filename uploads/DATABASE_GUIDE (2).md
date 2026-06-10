# Database Guide — Startup Ecosystem Networking Platform

This document describes the Supabase (Postgres) backend and how a front-end client should connect to it and query it. It is written to be handed directly to a developer or AI building the front end.

> **Document version:** 2.0 &nbsp;|&nbsp; **Schema:** v9 &nbsp;|&nbsp; **Last updated:** 2026-06-08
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

Demo data note: if the seed file was loaded, every demo user logs in with password `password123`. Emails follow the pattern `founder0@demo.test`, `investor3@demo.test`, `mentor1@demo.test`, `service0@demo.test`, `member0@demo.test`.

---

## 2. Core design pattern (important)

### People — class-table inheritance on profiles

Every user has one `profiles` row. Their `role_type` determines which child detail table holds role-specific data:

- `founder` → `founder_details` (skills)
- `investor` → `investor_profile_details` (invest focus, stage focus, check size)
- `mentor` → `mentor_profile_details` (expertise)
- `service_provider` → `service_provider_profile_details` (service type, specialty)
- `member` → no child table (basic profile using parent fields only)

Solo practitioners (angel investors, mentors, attorneys) are **people, not organizations**. Their role-specific data lives at the profile level.

### Organizations — class-table inheritance on orgs

Organizations are reserved for genuinely multi-person entities. Only three types exist:

- `startup` → `startup_details` (industry, niche, stage, team size)
- `vc` → `investor_details` (invest focus, stage focus, check size, AUM)
- `support_infra` → no child table (parent fields suffice)

A VC partner is a *person* (profiles, role_type = `investor`) linked to their *fund* (organizations, type = `vc`) via `memberships`. Their personal angel investing activity lives on `investor_profile_details`; the fund's data lives on `investor_details`.

### Listings — split by owner type

Listings are split into two tables to avoid polymorphic nullable foreign keys:

- `profile_listings` — owned by a person (non-nullable `profile_id`)
- `org_listings` — owned by an org (non-nullable `org_id`), with `created_by` tracking which member posted it

An `all_listings` view unions both tables for unified queries when needed.

---

## 3. Schema reference

UUIDs are primary keys everywhere. `created_at` is `timestamptz default now()` on every table. Tables that support editing also have `updated_at` (auto-set by trigger). Arrays are Postgres `text[]`.

### profiles — one row per human user
| column | type | notes |
|---|---|---|
| id | uuid | PK, = `auth.users.id` |
| name | text | required |
| email | text | required |
| linkedin_url | text | optional |
| bio | text | optional |
| role_type | text | `founder` \| `investor` \| `mentor` \| `service_provider` \| `member` |
| activity | text | role / what they do, e.g. "CEO", "CS Student" |
| workplace | text | where they work / study, e.g. "Sensmore", "TUM" |
| updated_at | timestamptz | auto-set on update |

### founder_details — person subtype: founders / students
| column | type | notes |
|---|---|---|
| profile_id | uuid | PK + FK → profiles.id |
| skills | text[] | the person's own skills |

### investor_profile_details — person subtype: solo angel investors
| column | type | notes |
|---|---|---|
| profile_id | uuid | PK + FK → profiles.id |
| invest_focus | text | sector / thesis |
| stage_focus | text | e.g. pre-seed, seed |
| check_size | numeric | typical ticket size |

### mentor_profile_details — person subtype: mentors
| column | type | notes |
|---|---|---|
| profile_id | uuid | PK + FK → profiles.id |
| expertise | text | area of expertise |

### service_provider_profile_details — person subtype: attorneys, tax, etc.
| column | type | notes |
|---|---|---|
| profile_id | uuid | PK + FK → profiles.id |
| service_type | text | e.g. legal, tax, accounting |
| specialty | text | more specific focus area |

### organizations — parent for all org types
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| type | text | `startup` \| `vc` \| `support_infra` |
| name | text | required |
| description | text | optional |
| website | text | optional |
| lat | double precision | optional, for map |
| lng | double precision | optional, for map |
| created_by | uuid | FK → profiles.id |
| updated_at | timestamptz | auto-set on update |

### startup_details — subtype of organizations (type = startup)
| column | type | notes |
|---|---|---|
| org_id | uuid | PK + FK → organizations.id |
| industry | text | |
| niche | text | |
| stage | text | `idea` \| `pre-seed` \| `seed` \| `series-a` \| `growth` |
| founded_year | int | |
| team_size | int | |

### investor_details — subtype of organizations (type = vc)
| column | type | notes |
|---|---|---|
| org_id | uuid | PK + FK → organizations.id |
| invest_focus | text | sector/thesis |
| stage_focus | text | e.g. pre-seed, seed |
| check_size | numeric | typical ticket |
| aum | numeric | assets under management |

### memberships — people ↔ orgs (many-to-many)
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id |
| org_id | uuid | FK → organizations.id |
| role | text | e.g. Founder, Partner, Program Lead |

Unique on (profile_id, org_id).

### profile_listings — things a person is looking for
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| profile_id | uuid | FK → profiles.id, non-nullable |
| target_type | text | `cofounder` \| `hire` \| `investor` \| `support` \| `startup` |
| field | text | optional sector filter, e.g. `fintech` |
| skills | text[] | for cofounder/hire listings: skills wanted |
| description | text | free text |
| is_active | boolean | default true; set false to close without deleting |
| updated_at | timestamptz | auto-set on update |

### org_listings — things an organization is looking for
| column | type | notes |
|---|---|---|
| id | uuid | PK |
| org_id | uuid | FK → organizations.id, non-nullable |
| created_by | uuid | FK → profiles.id; which member posted it |
| target_type | text | `cofounder` \| `hire` \| `investor` \| `support` \| `startup` |
| field | text | optional sector filter |
| skills | text[] | for cofounder/hire listings |
| description | text | free text |
| is_active | boolean | default true |
| updated_at | timestamptz | auto-set on update |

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
| updated_at | timestamptz | auto-set on update |

Self-connections are DB-blocked (`from_user <> to_user`). Reverse duplicates are prevented by a unique index on the sorted pair — if (A, B) exists, (B, A) cannot be inserted.

### Relationships at a glance
- profiles 1—0..1 founder_details
- profiles 1—0..1 investor_profile_details
- profiles 1—0..1 mentor_profile_details
- profiles 1—0..1 service_provider_profile_details
- organizations 1—0..1 startup_details *(startups)*
- organizations 1—0..1 investor_details *(vc)*
- profiles N—N organizations *(via memberships)*
- profiles 1—N profile_listings
- organizations 1—N org_listings
- profiles/organizations 1—N map_pins *(polymorphic owner)*
- profiles 1—N events *(host)*
- profiles N—N profiles *(via connections)*

---

## 4. Row-Level Security — what the client can do

RLS is ON for every table. General rules:

- **Read:** any authenticated user can read all tables except `connections`, which are visible only to the two people involved.
- **Write your own person data:** you can insert/update your own `profiles` row and your own role-specific detail table (e.g. `founder_details` where `profile_id = your uid`).
- **Write org data:** you can create an org where `created_by = your uid`. You can update an org (or its child details) if you're a **member**. Only the **creator** can delete an org.
- **Profile listings:** you can create/edit/delete your own listings (`profile_id = your uid`).
- **Org listings:** any **member** of the org can create/edit/delete the org's listings.
- **Map pins:** availability pins are owned by the person; office pins are managed by org members. Both types support full insert/update/delete.
- **Events:** you can create/edit/delete events where `host_id = your uid`.
- **Connections:** you send as `from_user = your uid`; the recipient updates the status. Self-connections are blocked at the DB level.

Practical implication: **if a write returns a permission error or a read returns `[]` unexpectedly, the user is probably not authenticated, or not a member of the org they're trying to act on.** That's RLS working, not a bug.

---

## 5. Reading data (supabase-js patterns)

### A person with their role-specific details
```js
const { data } = await supabase
  .from('profiles')
  .select(`*, founder_details(*),
           investor_profile_details(*),
           mentor_profile_details(*),
           service_provider_profile_details(*)`)
  .eq('id', userId)
  .single()
// Branch on data.role_type to decide which child is populated.
```

### All people of a specific role
```js
// All mentors
const { data } = await supabase
  .from('profiles')
  .select('*, mentor_profile_details(*)')
  .eq('role_type', 'mentor')
```

### An organization fully hydrated
```js
const { data } = await supabase
  .from('organizations')
  .select('*, startup_details(*), investor_details(*)')
  .eq('id', orgId)
  .single()
// data.type === 'startup'  -> startup_details populated, investor_details null
// data.type === 'vc'       -> investor_details populated, startup_details null
```

### List all startups for a directory
```js
const { data } = await supabase
  .from('organizations')
  .select('id, name, description, lat, lng, startup_details(industry, stage, team_size)')
  .eq('type', 'startup')
```

### Map query (pins within the visible bounds)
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

### People who work at an org
```js
const { data } = await supabase
  .from('memberships')
  .select('role, profiles(id, name, linkedin_url, bio, activity)')
  .eq('org_id', orgId)
```

### Listings

```js
// A person's own listings
const { data } = await supabase
  .from('profile_listings')
  .select('*')
  .eq('profile_id', userId)

// An org's listings (with who posted each one)
const { data } = await supabase
  .from('org_listings')
  .select('*, organizations(name, type), profiles!created_by(name)')
  .eq('org_id', orgId)

// All active listings seeking startups (unified feed)
const { data } = await supabase
  .from('all_listings')
  .select('*')
  .eq('target_type', 'startup')
  .eq('is_active', true)
```

### Matching: find startups for a listing
```js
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

### Create a profile after sign-up
```js
const { data: { user } } = await supabase.auth.getUser()

// Basic member (default)
await supabase.from('profiles').insert({
  id: user.id, name, email: user.email, role_type: 'member',
  activity: 'CS Student', workplace: 'TUM'
})

// Founder — also create the child detail row
await supabase.from('profiles').insert({
  id: user.id, name, email: user.email, role_type: 'founder',
  activity: 'CEO & Founder', workplace: 'My Startup'
})
await supabase.from('founder_details').insert({ profile_id: user.id, skills })

// Mentor
await supabase.from('profiles').insert({
  id: user.id, name, email: user.email, role_type: 'mentor',
  activity: 'Startup Coach', workplace: 'Independent'
})
await supabase.from('mentor_profile_details').insert({
  profile_id: user.id, expertise: 'go-to-market strategy'
})
```

### Create a startup (two-step: parent then child + membership)
```js
async function createStartup({ name, description, website, lat, lng, industry, niche, stage }) {
  const { data: { user } } = await supabase.auth.getUser()

  const { data: org, error } = await supabase
    .from('organizations')
    .insert({ type: 'startup', name, description, website, lat, lng, created_by: user.id })
    .select()
    .single()
  if (error) throw error

  await supabase.from('startup_details').insert({ org_id: org.id, industry, niche, stage })
  await supabase.from('memberships').insert({ profile_id: user.id, org_id: org.id, role: 'Founder' })
  return org
}
```
The same shape works for `vc` (insert `investor_details` instead) and `support_infra` (no child row — just org + membership).

### Post a listing
```js
// A founder seeking a co-founder (profile listing)
await supabase.from('profile_listings').insert({
  profile_id: user.id, target_type: 'cofounder',
  field: 'industrial AI', skills: ['Python', 'ML'],
  description: 'Need a CTO'
})

// A startup hiring (org listing — tracks who posted it)
await supabase.from('org_listings').insert({
  org_id: orgId, created_by: user.id, target_type: 'hire',
  skills: ['Go'], description: 'Senior backend engineer'
})

// Deactivate a filled listing
await supabase.from('profile_listings')
  .update({ is_active: false })
  .eq('id', listingId)
```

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
// Send (self-connections are DB-blocked)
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
- After sign-up, create the `profiles` row (and the role-specific child table row) — nothing else works until the profile exists.
- Creating startups/VCs is two inserts (parent + child). `support_infra` is one insert + membership.
- Solo practitioners (angels, mentors, service providers) are profiles with child detail tables, NOT organizations.
- Listings are split: use `profile_listings` for person-owned, `org_listings` for org-owned. Use `all_listings` view for a unified feed.
- Org listings track `created_by` — set it to `user.id` when inserting.
- An org's child data may be null in a combined select — branch on `organizations.type`.
- Org edits and office pins require the user to be a member of that org.
- `field` / `industry` are free text; use shared dropdown values so matching works.
- Coordinates are plain lat/lng floats; filter the map by a bounding box (range queries), not radius.
- `updated_at` is auto-managed by a database trigger — do NOT set it manually in updates.
- Use `is_active` to close filled listings instead of deleting them.
