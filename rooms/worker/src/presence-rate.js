// The presence rate limiter, apart from the Worker so it can be tested without a clock.
//
// A token bucket holding one second of the rate, kept as one integer: `pts`, the
// time (ms) the next message is due. A message may run ahead of `pts` by `slack`,
// the bucket less one message. Everything is whole milliseconds: the interval is
// rounded, so rates that do not divide 1000 run a hair off (6/s is one per 167 ms)
// but never drift, which fractions did (at 6/s the sixth of six at once was refused).
//
//   gate(pts, now, perSecond) -> { ok: true, pts }             accepted; store the new pts
//                             -> { ok: false, retry_after }    refused; pts is unchanged
export function gate(pts, now, perSecond) {
  const every = Math.max(1, Math.round(1000 / perSecond));          // ms between messages
  const capacity = Math.max(1, Math.round(1000 / every));           // one second's worth
  const slack = (capacity - 1) * every;
  const due = Math.max(Math.round(pts) || 0, now);
  if (due - now > slack) return { ok: false, retry_after: Math.max(0.01, Math.ceil((due - now - slack) / 10) / 100) };
  return { ok: true, pts: due + every };
}
