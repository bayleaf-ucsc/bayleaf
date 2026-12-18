// How the fan-out harness's sockets send presence after a `presence_rate` refusal,
// apart from the harness so it can be tested on a hand-set clock (test/pacer.mjs).
//
// What the guide tells builders: after a refusal stop sending, keep only the newest
// state, send it once when retry_after has passed, and do not ride the usual schedule
// on top of that. So each socket has one deadline (`notBefore`) and one timer:
//   - a refusal moves the deadline to at least now + retry_after, however many arrive;
//   - a state made before the deadline waits for it (only the newest is kept by the caller);
//   - a send that happened because of a wait (a retry or a late state) moves the
//     deadline one full `gap` on, so the next send is never closer than the cadence.
// `send(kind)` is called with 0 (sent as the state was made), 1 (retry after a refusal)
// or 2 (a state sent late, after a wait). With pause off (the harness as it was for the
// 2026-12-17 records) states always go out as made and a refusal schedules one retry
// unless one is already pending.
export class Pacer {
  constructor({ gap, pause = true, send, now = Date.now, setTimer = setTimeout, clearTimer = clearTimeout }) {
    Object.assign(this, { gap, pause, send, now, setTimer, clearTimer, notBefore: 0, timer: null, kind: null, waited: 0 });
  }
  made() {                                       // the caller has a new state
    if (!this.pause || (this.timer === null && this.now() >= this.notBefore)) return this.send(0);
    this.waited++;
    this.arm(2);
  }
  refused(retryAfterMs) {                        // a 429 presence_rate arrived
    if (!this.pause) { if (this.timer === null) this.timer = this.setTimer(() => { this.timer = null; this.send(1); }, retryAfterMs); return; }
    this.notBefore = Math.max(this.notBefore, this.now() + retryAfterMs);
    this.arm(1);
  }
  arm(kind) {                                    // one timer, always at the current deadline; a retry outranks a late state
    this.kind = this.kind === 1 ? 1 : kind;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = this.setTimer(() => {
      this.timer = null;
      if (this.now() < this.notBefore) return this.arm(this.kind);
      const k = this.kind; this.kind = null;
      this.notBefore = this.now() + this.gap;
      this.send(k);
    }, Math.max(0, this.notBefore - this.now()));
  }
}
