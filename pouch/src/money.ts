// Dollar amounts on BayLeaf's allowance meters, written the way the API
// dashboard writes them (api/src/templates/money.ts, issue #194): cents for
// ordinary amounts, but a sub-cent amount is never "$0.00". A few cheap
// requests cost hundredths of a cent, and "$0.00 of $5.00 used" after using
// BayLeaf reads as a meter that is not working. Under a cent: four decimals,
// or "<$0.0001". Exactly zero stays "$0.00"; amounts that round to a cent
// anyway (from $0.00995) keep two decimals.
//
// Core code with no UI, so the Usage panel, the control plane's usage file and
// the agent's `bayleaf` command can all share it.
import type { SealedModel } from './trust.ts';

export const usd = (n: number) =>
  n > 0 && n < 0.00995 ? (n < 0.0001 ? '<$0.0001' : '$' + n.toFixed(4)) : '$' + n.toFixed(2);

// A Sealed model's /sealed/models `pricing` as pi-ai model costs (USD per 1M
// tokens), for Pouch's own per-session cost column (an estimate; the meters
// are BayLeaf's). Cached prompt tokens (pi-ai's cacheRead) cost Tinfoil's
// cached-input rate, or the full input rate when none is listed, as
// api/src/routes/wellknown.ts prices them for OpenCode. The catalog is
// relayed unchecked, so a price that is not a finite, nonnegative number is
// not a price: without valid input and output rates there is no estimate
// (undefined), and an invalid cached rate falls back to the input rate.
const price = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
export function sealedCost(p: NonNullable<SealedModel['pricing']>) {
  const input = p.inputTokenPricePer1M, output = p.outputTokenPricePer1M, cached = p.cachedInputTokenPricePer1M;
  if (!price(input) || !price(output)) return undefined;
  return { input, output, cacheRead: price(cached) ? cached : input };
}
