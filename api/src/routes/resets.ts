/**
 * Redeeming an allowance reset (issue #194, part 4): browser session only,
 * hidden from the spec. Only the person redeems their own reset, from the API
 * dashboard: no API key, sandbox credential, app token or Campus Pass, so an
 * agent holding a key can read `resets` in `/usage` but never spend one.
 * Writes need the exact BayLeaf Origin and a custom header, so a cross-site
 * form cannot submit one. See `resets.ts` for the ledger.
 */
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Context } from 'hono';
import type { AppEnv } from '../types';
import { getSession } from '../utils/session';
import { allowancesEnabled } from '../allowances';
import { activeResetExpiries, redeemReset, resetSummary } from '../resets';

export const resetDashboardRoutes = new OpenAPIHono<AppEnv>();

const fail = (c: Context<AppEnv>, status: 401 | 403 | 404 | 409 | 503, error: string, message: string) =>
  c.json({ error, message }, status);

resetDashboardRoutes.use('*', async (c, next) => {
  c.header('Cache-Control', 'no-store');
  c.header('Referrer-Policy', 'same-origin');
  c.header('X-Frame-Options', 'DENY');
  c.header('Content-Security-Policy', "frame-ancestors 'none'; base-uri 'none'");
  if (!allowancesEnabled(c.env)) return fail(c, 404, 'not_found', 'Not found');
  await next();
});

resetDashboardRoutes.post('/redeem', async c => {
  if (c.req.header('Authorization'))
    return fail(c, 403, 'browser_session_required', 'Redeem allowance resets from the BayLeaf dashboard, not with an API key or app token.');
  // Before reading the session, so a forged request records no account activity.
  if (c.req.header('Origin') !== new URL(c.req.url).origin || c.req.header('X-BayLeaf-Action') !== 'allowance-reset')
    return fail(c, 403, 'invalid_origin', 'Submit from the BayLeaf dashboard.');
  const session = await getSession(c);
  if (!session) return fail(c, 401, 'login_required', 'Sign in to BayLeaf.');
  const result = await redeemReset(c.env, session.email);
  if (result.status === 'none') return fail(c, 409, 'no_reset_available', 'You have no allowance reset to redeem.');
  if (result.status === 'busy') return fail(c, 409, 'redemption_in_progress', 'A reset was just redeemed. Reload the page to see your meters.');
  if (result.status === 'empty')
    return fail(c, 409, 'meters_empty', 'Both of your meters are already at $0.00, so your reset was kept for later.');
  if (result.status === 'unavailable')
    return fail(c, 503, 'allowances_unavailable', 'Allowances are temporarily unavailable. Your reset was not used; please retry shortly.');
  if (result.status === 'unknown')
    return fail(c, 503, 'reset_state_unknown', 'BayLeaf could not confirm whether your reset was used. Reload the page in a minute: if your meters were not emptied and the reset is gone, ask BayLeaf support for a replacement.');
  const [resets, expiries] = await Promise.all([resetSummary(c.env, session.email), activeResetExpiries(c.env, session.email)]);
  return c.json({ redeemed: { expires_at: result.expires_at }, meters: result.meters, resets, expiries });
});

resetDashboardRoutes.all('*', c => fail(c, 404, 'not_found', 'Not found'));
