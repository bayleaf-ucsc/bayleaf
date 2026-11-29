/*
 * BayLeaf Rooms: capability and owner-authority model (Alloy 6, linear-time temporal).
 *
 * Source of truth modelled (paths relative to the repo root):
 *   rooms/worker/src/index.js   cited as  js:NNN
 *   rooms/DESIGN.md             cited as  D:NNN
 *   api/src/routes/rooms.ts     cited as  api:NNN
 * Line numbers are as of commit 414df4a (2026-11-29).
 *
 * Method: every await in the code is a point where other transitions may interleave.
 * Each owner RPC and each participant request is therefore split into a "check" step
 * and an "act" step, held apart by an in-flight atom (Call, Req). Anything that runs
 * synchronously inside one Durable Object turn is a single step.
 *
 * Over-approximation is deliberate wherever the code's exact trigger is awkward to
 * encode (destroy triggers, ticket expiry, failures): more behaviours than the code
 * can produce, so a passing safety check means something; a counterexample must be
 * checked against the code by hand (see README.md).
 */
module rooms

-- ---------------------------------------------------------------------------
-- Static vocabulary

-- Participant scopes, js:433. Every credential reads, exports and gets tickets
-- (js:631-669); scopes add powers. Roles are shorthands only (js:434).
abstract sig Scope {}
one sig SPresence, SAppend, SManage extends Scope {}

-- Participant-plane operations (js:631-684 HTTP, js:859-890 socket).
abstract sig Op {}
one sig Read, Export, MintTicket, Append, Presence, Redact extends Op {}

-- Scope each op needs: append js:645,866; presence js:866; redact js:672.
fun need : Op -> lone Scope { Append -> SAppend + Presence -> SPresence + Redact -> SManage }

-- Owner plane: the API passes account_generation as `owner` (api:73-80, D:59).
sig Owner {}

-- Owner-plane credentials at the API. Ordinary keys and sandbox credentials act
-- for the account (api:73-80); app tokens carry rooms.read or rooms.manage.
abstract sig Kind {}
one sig Key, ReadToken, ManageToken extends Kind {}
sig ApiCred { aowner: one Owner, kind: one Kind }

-- Owner operations that change authority (reads such as list/get/export are
-- omitted: they grant nothing new).
abstract sig OwnerOp {}
one sig OCreate, OIssue, ORevoke, ODelete extends OwnerOp {}

-- Route table: create/update/issue use `write`, delete/list/revoke use `manage`,
-- both requireScope('rooms.manage') (api:134-136 and the route definitions after them).
fun permits : Kind -> OwnerOp { Key -> OwnerOp + ManageToken -> OwnerOp }

-- A room id. Ids are random (js:238), so each atom is created at most once.
-- `owner` is the D1 rooms.owner column, fixed at insert (js:240).
sig Room { owner: one Owner, var row: lone RowState, var table: set Cred }
abstract sig RowState {}
one sig Live, Destroying extends RowState {}      -- D1 CHECK, D:94

-- An rk_ credential. Scopes are fixed at issue (js:528-531); nothing rewrites them.
sig Cred { scopes: set Scope, var mintedFor: lone Room, var minter: lone ApiCred }

-- Anyone who can present secrets: browsers, agents, owners' scripts. A principal
-- may hold API credentials (an owner) and/or rk_ secrets (a participant).
sig Principal { api: set ApiCred, var holds: set Cred }

-- ---------------------------------------------------------------------------
-- Mutable state

var sig Retired in Owner {}             -- retired_owners fence, js:317, D:96
var sig ApiRevoked in ApiCred {}        -- API key or app token revoked

var sig Used in Room {}                 -- id ever inserted into D1
var sig Creating in Room {}             -- D1 row inserted, stub.create not yet run (js:243-245)
var sig DoExists in Room {}             -- DO meta has room_id (js:468)
var sig DoDestroying in Room {}         -- in-memory this.destroying (js:475, 556): lost on eviction
var sig Tearing in Room {}              -- a teardown() call is running on this instance (js:555-566):
                                        -- distinct from the flag, which create() can clear mid-teardown
var sig TornDown in Room {}             -- some teardown reached deleteAll (js:564)
var sig Gone in Room {}                 -- D1 row deleted by destroyRoom: deletion complete (js:181)
var sig RoomExpired in Room {}          -- now >= expires_at (DO and D1 assumed to agree)

var sig Minted in Cred {}
var sig Revoked in Cred {}              -- creds.revoked = 1, js:543
var sig CredExpired in Cred {}          -- creds.expires_at <= now, js:702

-- In-flight owner RPC (API request relayed to RoomManagement). cphase marks it active.
abstract sig Phase {}
one sig Authed, Owned extends Phase {}
sig Call { var cphase: lone Phase, var capi: lone ApiCred, var ccaller: lone Principal,
           var cop: lone OwnerOp, var croom: lone Room }

-- In-flight participant HTTP request that has authenticated (js:625) and is
-- awaiting (rate limit js:627, body js:648/657/674) before its recheck. qop marks it active.
sig Req { var qp: lone Principal, var qc: lone Cred, var qr: lone Room, var qop: lone Op }

-- Single-use WebSocket ticket stored in the room's SQLite (js:661). tc marks it present.
sig Tkt { var tc: lone Cred, var tr: lone Room }

-- Open hibernatable WebSocket, tagged with its credential (js:841). sc marks it open.
sig Sock { var sp: lone Principal, var sc: lone Cred, var sr: lone Room }

-- Event log: what the step just taken did (read in the post-state). Empty otherwise.
one sig Ev { var did: set Principal -> Cred -> Room -> Op,
             var odid: set ApiCred -> Room -> OwnerOp }

let unchanged[x] { (x)' = (x) }

pred noEvent { no Ev.did' and no Ev.odid' }
pred keepOwners { unchanged[Retired] unchanged[ApiRevoked] }
pred keepRooms { unchanged[row] unchanged[Used] unchanged[Creating] unchanged[DoExists]
  unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired] }
pred keepCreds { unchanged[table] unchanged[Minted] unchanged[Revoked] unchanged[CredExpired]
  unchanged[mintedFor] unchanged[minter] unchanged[holds] }
pred keepCalls { unchanged[cphase] unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom] }
pred keepReqs { unchanged[qp] unchanged[qc] unchanged[qr] unchanged[qop] }
pred keepTkts { unchanged[tc] unchanged[tr] }
pred keepSocks { unchanged[sp] unchanged[sc] unchanged[sr] }

-- current(id), js:714-717, after credById/validCred js:700-704: the room exists,
-- is not mid-teardown, is not expired; the credential is in this room's table,
-- not revoked, not expired.
pred current[c: Cred, r: Room] {
  r in DoExists - DoDestroying - RoomExpired
  c in r.table - Revoked - CredExpired
}

-- ---------------------------------------------------------------------------
-- Initial state: nothing exists yet.

pred init {
  no Retired and no ApiRevoked
  no row and no table and no Used and no Creating and no DoExists and no DoDestroying and no Tearing
  no TornDown and no Gone and no RoomExpired
  no Minted and no Revoked and no CredExpired and no mintedFor and no minter and no holds
  no cphase and no qop and no tc and no sc
  no Ev.did and no Ev.odid
}

-- ---------------------------------------------------------------------------
-- Owner plane

-- API authentication and scope gate, run once at middleware (api:83-88, 134-136).
-- Nothing after this point re-checks the API credential.
pred apiAuth[x: Call, p: Principal, k: ApiCred, op: OwnerOp, r: Room] {
  no x.cphase
  k in p.api
  k not in ApiRevoked
  op in permits[k.kind]
  cphase' = cphase ++ x -> Authed
  capi' = capi ++ x -> k
  ccaller' = ccaller ++ x -> p
  cop' = cop ++ x -> op
  croom' = croom ++ x -> r
  noEvent keepOwners keepRooms keepCreds keepReqs keepTkts keepSocks
}

-- createRoom's D1 insert: quota and retired fence in one statement (js:240-244).
-- The retired check in call() (js:330) is subsumed. The call ends here in the model;
-- stub.create runs later as createDO (js:245), and no step links them back.
pred createRow[x: Call] {
  x.cphase = Authed and x.cop = OCreate
  let k = x.capi, r = x.croom {
    k.aowner not in Retired
    r not in Used and r.owner = k.aowner
    row' = row ++ r -> Live
    Used' = Used + r
    Creating' = Creating + r
    Ev.odid' = k -> r -> OCreate
  }
  cphase' = cphase - x -> Phase
  no Ev.did'
  unchanged[DoExists] unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepReqs keepTkts keepSocks
}

-- Room.create (js:473-484): refuses only if meta room_id is already set; clears
-- the in-memory destroying flag (js:475); never consults D1.
pred createDO[r: Room] {
  r in Creating and r not in DoExists
  Creating' = Creating - r
  DoExists' = DoExists + r
  DoDestroying' = DoDestroying - r
  noEvent unchanged[row] unchanged[Used] unchanged[Tearing] unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- PROPOSED FIX, part 1 (not in the code): teardown leaves a tombstone meta row
-- after deleteAll, create() refuses a tombstoned object and never clears the flag.
-- TornDown stands for the tombstone: it is storage, so it survives eviction.
pred createDOFixed[r: Room] {
  r in Creating and r not in DoExists and r not in TornDown
  Creating' = Creating - r
  DoExists' = DoExists + r
  noEvent unchanged[row] unchanged[Used] unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown]
  unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- stub.create threw: the row is deleted directly (js:246). Over-approximation: the
-- object may or may not have written its meta before throwing.
pred createFail[r: Room] {
  r in Creating
  Creating' = Creating - r
  row' = row - r -> RowState
  DoExists' = DoExists or DoExists' = DoExists + r
  noEvent unchanged[Used] unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- Fix, reset between deleteAll and the tombstone write (review of #184): the two
-- are separate storage operations, so a reset can keep the wipe and lose the
-- tombstone. Input gates deliver no other event between them (deleteAll is a
-- storage await), so the wipe and the reset are one step here. The row stays
-- destroying (deleteRow needs TornDown), a late create may succeed, and the cron
-- retries teardown; the properties below must still hold.
pred wipeThenEvictFixed[r: Room] {
  r in Tearing
  Tearing' = Tearing - r
  DoDestroying' = DoDestroying - r
  DoExists' = DoExists - r
  table' = table - r -> Cred
  tc' = tc - (tr.r <: tc) and tr' = tr - (tr.r <: tr)
  qop' = qop - (qr.r <: qop)
  noEvent unchanged[row] unchanged[Used] unchanged[Creating] unchanged[TornDown] unchanged[Gone]
  unchanged[RoomExpired]
  unchanged[Minted] unchanged[Revoked] unchanged[CredExpired] unchanged[mintedFor] unchanged[minter] unchanged[holds]
  keepOwners keepCalls unchanged[qp] unchanged[qc] unchanged[qr] keepSocks
}

-- PROPOSED FIX, part 2: on a failed create, use the single destroy path (mark the
-- row destroying and leave it for destroyRoom or the cron) instead of deleting it.
pred createFailFixed[r: Room] {
  r in Creating
  Creating' = Creating - r
  row' = row ++ r -> Destroying
  -- the object may have written meta before throwing, but only if not tombstoned
  DoExists' = DoExists or (r not in TornDown and DoExists' = DoExists + r)
  noEvent unchanged[Used] unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- call() retired fence (js:330) then owned() (js:212-218): D1 row live, owned by
-- this owner, not expired. Nothing touches the Durable Object yet.
pred ownedCheck[x: Call] {
  x.cphase = Authed and x.cop in OIssue + ORevoke + ODelete
  let k = x.capi, r = x.croom {
    k.aowner not in Retired
    r.row = Live and r not in RoomExpired and r.owner = k.aowner
  }
  cphase' = cphase ++ x -> Owned
  noEvent unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepOwners keepRooms keepCreds keepReqs keepTkts keepSocks
}

-- Room.issue after its sha256 await (js:514-532): the only re-check is
-- `!this.exists || this.destroying` (js:518). The secret goes to the API caller.
pred issueAct[x: Call, c: Cred] {
  x.cphase = Owned and x.cop = OIssue
  let k = x.capi, r = x.croom, p = x.ccaller {
    r in DoExists - DoDestroying
    c not in Minted
    Minted' = Minted + c
    table' = table + r -> c
    mintedFor' = mintedFor + c -> r
    minter' = minter + c -> k
    holds' = holds + p -> c
    Ev.odid' = k -> r -> OIssue
  }
  cphase' = cphase - x -> Phase
  no Ev.did'
  unchanged[Revoked] unchanged[CredExpired]
  keepOwners keepRooms unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepReqs keepTkts keepSocks
}

-- Room.revoke (js:542-546): synchronous; marks the row in this room's table and
-- ends that credential's sockets. A foreign credential id matches no row.
pred revokeAct[x: Call, c: Cred] {
  x.cphase = Owned and x.cop = ORevoke
  let k = x.capi, r = x.croom {
    (c in r.table) implies {
      Revoked' = Revoked + c
      sc' = sc - (sc :> c) and sp' = sp - ((sc.c) <: sp) and sr' = sr - ((sc.c) <: sr)
    } else { unchanged[Revoked] keepSocks }
    Ev.odid' = k -> r -> ORevoke
  }
  cphase' = cphase - x -> Phase
  no Ev.did'
  unchanged[table] unchanged[Minted] unchanged[CredExpired] unchanged[mintedFor] unchanged[minter] unchanged[holds]
  keepOwners keepRooms unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepReqs keepTkts
}

-- deleteRoom: owned() passed, now destroyRoom's first statement (js:179, 286).
pred deleteMark[x: Call] {
  x.cphase = Owned and x.cop = ODelete
  let r = x.croom {
    (some r.row) implies row' = row ++ r -> Destroying else unchanged[row]
    Ev.odid' = x.capi -> r -> ODelete
  }
  cphase' = cphase - x -> Phase
  no Ev.did'
  unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[DoDestroying] unchanged[Tearing] unchanged[TornDown]
  unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepReqs keepTkts keepSocks
}

-- Any in-flight call may fail or return an error (RPC error, timeout, not_found).
pred callDrop[x: Call] {
  some x.cphase
  cphase' = cphase - x -> Phase
  noEvent keepOwners keepRooms keepCreds unchanged[capi] unchanged[ccaller] unchanged[cop] unchanged[croom]
  keepReqs keepTkts keepSocks
}

-- ---------------------------------------------------------------------------
-- The single destroy path, destroyRoom (js:178-182), as three steps, run by owner
-- delete, retirement (js:316-321), cron (js:185-192) or the alarm (js:603-611).

-- Non-owner triggers of the first UPDATE: retirement, expiry (cron or alarm).
pred autoMark[r: Room] {
  some r.row
  r.owner in Retired or r in RoomExpired
  row' = row ++ r -> Destroying
  noEvent unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[DoDestroying] unchanged[Tearing]
  unchanged[TornDown] unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- teardown() start (js:555-560): destroying = true, every socket gets `end`.
-- Over-approximation: allowed whenever the row is destroying or already gone
-- (a retire loop or alarm can reach teardown after another destroyer deleted the row).
pred teardownStart[r: Room] {
  r.row = Destroying or (r in Used and no r.row)
  DoDestroying' = DoDestroying + r
  Tearing' = Tearing + r
  sc' = sc - (sr.r <: sc) and sp' = sp - (sr.r <: sp) and sr' = sr - (sr.r <: sr)
  noEvent unchanged[row] unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[TornDown]
  unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts
}

-- teardown() end: deleteAll (js:564) wipes meta, creds and tickets in one storage
-- operation. It needs the teardown still running on this instance (Tearing), not
-- the flag: teardown() never re-reads this.destroying, so a create() that cleared
-- the flag mid-teardown does not stop it.
pred teardownFinish[r: Room] {
  r in Tearing
  Tearing' = Tearing - r
  DoExists' = DoExists - r
  TornDown' = TornDown + r
  table' = table - r -> Cred
  tc' = tc - (tr.r <: tc) and tr' = tr - (tr.r <: tr)
  noEvent unchanged[row] unchanged[Used] unchanged[Creating] unchanged[DoDestroying] unchanged[Gone]
  unchanged[RoomExpired]
  unchanged[Minted] unchanged[Revoked] unchanged[CredExpired] unchanged[mintedFor] unchanged[minter] unchanged[holds]
  keepOwners keepCalls keepReqs keepSocks
}

-- destroyRoom's last statement (js:181), after its teardown returned. This is
-- where deleteRoom and retireOwner report success (js:287, 320).
pred deleteRow[r: Room] {
  r.row = Destroying and r in TornDown
  row' = row - r -> RowState
  Gone' = Gone + r
  noEvent unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[DoDestroying] unchanged[Tearing]
  unchanged[TornDown] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- Durable Object reset (deploy, crash, eviction): in-memory state is lost, so the
-- destroying flag is cleared and an in-progress teardown aborts; in-flight requests
-- on that object fail. Hibernated sockets are kept (worst case).
pred evict[r: Room] {
  DoDestroying' = DoDestroying - r
  Tearing' = Tearing - r
  qop' = qop - (qr.r <: qop)
  noEvent unchanged[row] unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[TornDown]
  unchanged[Gone] unchanged[RoomExpired]
  keepOwners keepCreds keepCalls unchanged[qp] unchanged[qc] unchanged[qr] keepTkts keepSocks
}

-- ---------------------------------------------------------------------------
-- Environment: time, revocation of API credentials, retirement, leaking links.

pred retire[o: Owner] {
  Retired' = Retired + o
  noEvent unchanged[ApiRevoked] keepRooms keepCreds keepCalls keepReqs keepTkts keepSocks
}
pred revokeApi[k: ApiCred] {
  ApiRevoked' = ApiRevoked + k
  noEvent unchanged[Retired] keepRooms keepCreds keepCalls keepReqs keepTkts keepSocks
}
pred expireRoom[r: Room] {
  r in Used
  RoomExpired' = RoomExpired + r
  noEvent unchanged[row] unchanged[Used] unchanged[Creating] unchanged[DoExists] unchanged[DoDestroying] unchanged[Tearing]
  unchanged[TornDown] unchanged[Gone]
  keepOwners keepCreds keepCalls keepReqs keepTkts keepSocks
}
pred expireCred[c: Cred] {
  c in Minted
  CredExpired' = CredExpired + c
  noEvent unchanged[table] unchanged[Minted] unchanged[Revoked] unchanged[mintedFor] unchanged[minter]
  unchanged[holds]
  keepOwners keepRooms keepCalls keepReqs keepTkts keepSocks
}
-- Capability links are bearer secrets: anyone shown one holds it (rooms-v2.md:75).
pred share[p1, p2: Principal, c: Cred] {
  c in p1.holds
  holds' = holds + p2 -> c
  noEvent unchanged[table] unchanged[Minted] unchanged[Revoked] unchanged[CredExpired]
  unchanged[mintedFor] unchanged[minter]
  keepOwners keepRooms keepCalls keepReqs keepTkts keepSocks
}

-- ---------------------------------------------------------------------------
-- Participant plane (Room.fetch, js:615-685). The Worker routes by the URL's
-- room id to that room's object (js:411-415, 176), so a secret is looked up only
-- in the table of the room named in the URL.

-- Entry checks (js:618-622) and authenticate (js:625, 694-704). Any room r may be
-- targeted with any held secret.
pred reqStart[q: Req, p: Principal, c: Cred, r: Room, op: Op] {
  no q.qop
  c in p.holds
  r in DoExists - RoomExpired
  c in r.table - Revoked - CredExpired
  qop' = qop ++ q -> op
  qp' = qp ++ q -> p
  qc' = qc ++ q -> c
  qr' = qr ++ q -> r
  noEvent keepOwners keepRooms keepCreds keepCalls keepTkts keepSocks
}

-- After the last await: the recheck (js:628, 650, 658, 675) then the synchronous act
-- (append js:751-785, ticket js:659-662, export js:665-668, redact js:676-681).
-- The scope test at js:645/672 precedes the await but scopes never change.
pred reqAct[q: Req] {
  some q.qop
  let p = q.qp, c = q.qc, r = q.qr, op = q.qop {
    current[c, r]
    op in Read + Export + MintTicket + Append + Redact
    need[op] in c.scopes
    Ev.did' = p -> c -> r -> op
    (op = MintTicket) implies (some t: Tkt | no t.tc and tc' = tc ++ t -> c and tr' = tr ++ t -> r)
      else keepTkts
  }
  qop' = qop - q -> Op
  no Ev.odid'
  unchanged[qp] unchanged[qc] unchanged[qr]
  keepOwners keepRooms keepCreds keepCalls keepSocks
}

-- Mutant for model validation: the same act without the post-await recheck, only
-- the scope test. Expected to break A3.
pred reqActNoRecheck[q: Req] {
  some q.qop
  let p = q.qp, c = q.qc, r = q.qr, op = q.qop {
    op in Read + Export + MintTicket + Append + Redact
    need[op] in c.scopes
    Ev.did' = p -> c -> r -> op
    (op = MintTicket) implies (some t: Tkt | no t.tc and tc' = tc ++ t -> c and tr' = tr ++ t -> r)
      else keepTkts
  }
  qop' = qop - q -> Op
  no Ev.odid'
  unchanged[qp] unchanged[qc] unchanged[qr]
  keepOwners keepRooms keepCreds keepCalls keepSocks
}

-- A request may fail at any point (401, 429, bad body, network).
pred reqDrop[q: Req] {
  some q.qop
  qop' = qop - q -> Op
  noEvent unchanged[qp] unchanged[qc] unchanged[qr]
  keepOwners keepRooms keepCreds keepCalls keepTkts keepSocks
}

-- live() (js:826-856): consume the ticket, current() on its credential (js:831),
-- accept the socket and replay the log (a Read). The ticket URL is itself a bearer
-- secret, so any principal may redeem it. Ticket expiry (60 s) is not modelled.
pred redeem[t: Tkt, s: Sock, p: Principal] {
  some t.tc and no s.sc
  let c = t.tc, r = t.tr {
    r in DoExists - RoomExpired               -- js:618-622 before live()
    tc' = tc - t -> Cred and tr' = tr - t -> Room
    current[c, r] implies {
      sc' = sc ++ s -> c and sp' = sp ++ s -> p and sr' = sr ++ s -> r
      Ev.did' = p -> c -> r -> Read
    } else { keepSocks and no Ev.did' }
  }
  no Ev.odid'
  keepOwners keepRooms keepCreds keepCalls keepReqs
}

-- webSocketMessage (js:859-890): synchronous, current() on every frame.
pred sockAct[s: Sock, op: Op] {
  some s.sc
  op in Append + Presence
  let p = s.sp, c = s.sc, r = s.sr {
    current[c, r]
    need[op] in c.scopes
    Ev.did' = p -> c -> r -> op
  }
  no Ev.odid'
  keepOwners keepRooms keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- broadcast to this socket (js:915-922): endStale first ends sockets of revoked
-- or expired credentials (js:930-935); content broadcasts originate only in handlers
-- that passed current() in this room (append, redact, presence, connect).
pred sockDeliver[s: Sock] {
  some s.sc
  let p = s.sp, c = s.sc, r = s.sr {
    c not in Revoked + CredExpired
    r in DoExists - DoDestroying - RoomExpired
    Ev.did' = p -> c -> r -> Read
  }
  no Ev.odid'
  keepOwners keepRooms keepCreds keepCalls keepReqs keepTkts keepSocks
}

-- Sockets close for many reasons (client, failed current() js:862, errors).
pred sockClose[s: Sock] {
  some s.sc
  sc' = sc - s -> Cred and sp' = sp - s -> Principal and sr' = sr - s -> Room
  noEvent keepOwners keepRooms keepCreds keepCalls keepReqs keepTkts
}

pred stutter { noEvent keepOwners keepRooms keepCreds keepCalls keepReqs keepTkts keepSocks }

-- ---------------------------------------------------------------------------
-- Transition systems

pred common {
  (some x: Call, p: Principal, k: ApiCred, op: OwnerOp, r: Room | apiAuth[x, p, k, op, r])
  or (some x: Call | createRow[x] or ownedCheck[x] or deleteMark[x] or callDrop[x])
  or (some x: Call, c: Cred | issueAct[x, c] or revokeAct[x, c])
  or (some r: Room | autoMark[r] or teardownStart[r]
        or teardownFinish[r] or deleteRow[r] or evict[r] or expireRoom[r])
  or (some o: Owner | retire[o])
  or (some k: ApiCred | revokeApi[k])
  or (some c: Cred | expireCred[c])
  or (some p1, p2: Principal, c: Cred | share[p1, p2, c])
  or (some q: Req, p: Principal, c: Cred, r: Room, op: Op | reqStart[q, p, c, r, op])
  or (some q: Req | reqDrop[q])
  or (some t: Tkt, s: Sock, p: Principal | redeem[t, s, p])
  or (some s: Sock, op: Op | sockAct[s, op])
  or (some s: Sock | sockDeliver[s] or sockClose[s])
  or stutter
}

pred asBuilt { some r: Room | createDO[r] or createFail[r] }
pred fixed   { some r: Room | createDOFixed[r] or createFailFixed[r] or wipeThenEvictFixed[r] }
pred trace          { init and always (common or asBuilt or (some q: Req | reqAct[q])) }
pred traceNoRecheck { init and always (common or asBuilt or (some q: Req | reqActNoRecheck[q])) }
pred traceFixed     { init and always (common or fixed or (some q: Req | reqAct[q])) }

-- Helpers over the event log.
fun actCred : set Cred { Principal.(Ev.did).Op.Room }
fun actRoom[op: Op] : set Room { Cred.((Principal.(Ev.did)).op) }
fun actRooms : set Room { Cred.(Principal.(Ev.did)).Op }

-- ---------------------------------------------------------------------------
-- Properties

-- A1 no amplification: every participant act is within the credential's scopes
-- as issued, and only issued credentials act. There is no derivation operation
-- (no attenuate/derive in js); tickets and sockets inherit their credential.
pred A1 { always all p: Principal, c: Cred, r: Room, op: Op |
  p -> c -> r -> op in Ev.did implies (c in Minted and need[op] in c.scopes) }

-- A2 room isolation: a credential only ever acts on the room it was issued for.
pred A2 { always all p: Principal, c: Cred, r: Room, op: Op |
  p -> c -> r -> op in Ev.did implies c.mintedFor = r }

-- A3a revocation: once revoked, never again used (including check/await/act).
pred A3a { always all c: Cred | c in Revoked implies after always c not in actCred }
-- A3b credential expiry, same shape.
pred A3b { always all c: Cred | c in CredExpired implies after always c not in actCred }
-- A3c room deletion complete (D1 row deleted after teardown): no act on the room.
pred A3c { always all r: Room | r in Gone implies after always r not in actRooms }
-- A3d room expiry: no act after expires_at.
pred A3d { always all r: Room | r in RoomExpired implies after always r not in actRooms }

-- A4 owner authority: every authority-changing owner act is by a credential of
-- the room's owner whose kind permits it, and participant secrets never cause one
-- (no participant transition writes Ev.odid). Every mint traces to such an act.
pred A4 {
  always all k: ApiCred, r: Room, op: OwnerOp | k -> r -> op in Ev.odid implies
    (k.aowner = r.owner and op in permits[k.kind])
  always all c: Cred | (c not in Minted and after c in Minted) implies
    (after (some k: ApiCred | k -> c.mintedFor -> OIssue in Ev.odid and k.aowner = c.mintedFor.owner))
}
-- A4s strict: once an API credential is revoked, no later owner act uses it.
-- Expected to fail: the API checks once at middleware and never rechecks.
pred A4s { always all k: ApiCred | k in ApiRevoked implies after always no Ev.odid[k] }
-- A4t: once an API credential is revoked, nothing it minted is used again.
-- Expected to fail by design: rk_ links are independent of the token that minted them.
pred A4t { always all k: ApiCred | k in ApiRevoked implies
  after always no (minter.k & actCred) }

-- A5 deletion: a room whose deletion completed accepts no further appends.
pred A5 { always all r: Room | r in Gone implies after always r not in actRoom[Append] }
-- A5v visible deletion: once the D1 row is no longer live (owner sees not_found,
-- js:214-216), no appends. Expected to fail: the row is marked before teardown.
pred A5v { always all r: Room | (r in Used and r.row != Live) implies after always r not in actRoom[Append] }

-- R1 retirement (D:84, js:316-321): once an owner is retired and has no rows left,
-- no credential of theirs is usable and none is minted (checked directly, not only
-- through later use).
pred R1 { always all o: Owner |
  (o in Retired and no (owner.o & (row.RowState + Creating))) implies
    ((after always no (Minted & mintedFor.(owner.o) & actCred))
      and always no ((Minted' - Minted) & mintedFor'.(owner.o))) }

-- P6 no orphan authority: a usable credential's room has a D1 row (so the owner
-- can still see, revoke and delete it), or is being torn down.
pred P6 { always all c: Cred, r: Room |
  (c in r.table - Revoked - CredExpired and r in DoExists - DoDestroying) implies some r.row }

-- ---------------------------------------------------------------------------
-- Commands. Scope: 2 owners, 2 rooms, 3 creds, 2 principals, 2 API creds, 2 calls,
-- 1 request, 1 ticket, 1 socket, up to 16 steps (bounded model checking).

check A1 { trace implies A1 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A2 { trace implies A2 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A3a { trace implies A3a } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A3b { trace implies A3b } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A3c { trace implies A3c } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A3d { trace implies A3d } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A4 { trace implies A4 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A4s { trace implies A4s } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A4t { trace implies A4t } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A5 { trace implies A5 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check A5v { trace implies A5v } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check R1 { trace implies R1 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check P6 { trace implies P6 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps

-- The proposed fix, same scope: the room-lifecycle properties should hold again.
check F_A3c { traceFixed implies A3c } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check F_A5 { traceFixed implies A5 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check F_R1 { traceFixed implies R1 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check F_P6 { traceFixed implies P6 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check F_A3a { traceFixed implies A3a } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
check F_A4 { traceFixed implies A4 } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
run F_V2 { traceFixed and some s: Sock, r: Room | eventually (
    sockDeliver[s] and s.sr = r and after eventually r in Gone) } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps

-- Non-vacuity of the reset step: a reset between wipe and tombstone, then a late
-- create on the same room, is reachable (and the F_ checks above still hold).
run F_V5_wipeResetThenCreate { traceFixed and some r: Room | eventually (
    wipeThenEvictFixed[r] and after eventually r in DoExists) }
  for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps

-- Model validation: the mutant without the recheck must break revocation.
check M1_A3a_noRecheck { traceNoRecheck implies A3a } for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps

-- Non-vacuity: each run must be satisfiable, or the checks above are hollow. Each
-- witness binds its events to the same credential or room, in the stated order.
run V1_appendThenRevoked { trace and some c: Cred, r: Room | eventually (
    (some p: Principal | p -> c -> r -> Append in Ev.did) and after eventually c in Revoked) }
  for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
run V2_socketDeliveryThenDeleted { trace and some s: Sock, r: Room | eventually (
    sockDeliver[s] and s.sr = r and after eventually r in Gone) }
  for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
run V3_readOnlyExports { trace and eventually (some c: Cred | no c.scopes and c in actCred and Export in Room.(c.(Principal.(Ev.did)))) }
  for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
run V4_evictMidTeardown { trace and eventually (some r: Room | r in DoDestroying and after (r not in DoDestroying and r in DoExists)) }
  for 3 but 2 Owner, 2 Room, 3 Cred, 2 Principal, 2 ApiCred, 2 Call, 1 Req, 1 Tkt, 1 Sock, 1..16 steps
