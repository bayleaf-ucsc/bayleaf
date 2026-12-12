import type { FC } from 'hono/jsx';
import { cardStyle } from './layout';
import type { MeterView } from '../allowances';
import { usd } from './money';

/**
 * Allowance resets (issue #194, part 4): shown only to someone holding at
 * least one. Counts and expiry dates only: who granted a reset and why stay
 * with operators. Redeeming posts to the session-only `/dashboard/resets/redeem`
 * (routes/resets.ts), which uses the soonest-expiring reset.
 */
export const AllowanceResetsCard: FC<{ available: number; expiries: string[]; meters: MeterView | null; covers: string }> =
  ({ available, expiries, meters, covers }) => {
  const empty = !!meters && meters.session.used === 0 && meters.weekly.used === 0;
  return (
    <section id="allowance-resets" class={cardStyle}>
      <style>{`
        #allowance-resets ul { padding-left: 1.25rem; }
        #allowance-resets button { font: inherit; padding: .4rem .75rem; cursor: pointer; border: 1px solid #003c6c; border-radius: 4px; background: #003c6c; color: white; }
        #allowance-resets button:disabled { opacity: .6; cursor: default; }
      `}</style>
      <h2>Allowance resets</h2>
      <p id="reset-count">You have {available} allowance {available === 1 ? 'reset' : 'resets'}.</p>
      <p>Redeeming one empties both your 5-hour session meter and your weekly meter for {covers}, right away.
        It uses the reset that expires soonest. Costs that post after you redeem (from requests still running or just finished) are charged to the emptied week.</p>
      {meters && <p id="reset-meters">Now: session {usd(meters.session.used)} of {usd(meters.session.limit)},
        week {usd(meters.weekly.used)} of {usd(meters.weekly.limit)}.</p>}
      <ul id="reset-expiries" aria-label="Your allowance resets">
        {expiries.map(at => <li>Expires <time datetime={at}>{at}</time></li>)}
      </ul>
      <p><button type="button" id="reset-redeem" disabled={empty}>Redeem a reset</button></p>
      <p id="reset-status" role="status">{empty ? 'Both meters are already at $0.00. Keep your reset for when you need it.' : ''}</p>
      <script dangerouslySetInnerHTML={{ __html: `
(() => {
  const when = iso => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
  for (const t of document.querySelectorAll('#reset-expiries time')) t.textContent = when(t.dateTime);
  const button = document.getElementById('reset-redeem'), status = document.getElementById('reset-status');
  const money = ${usd.toString()};
  button.onclick = async () => {
    if (!confirm('Redeem one allowance reset now? It empties both your 5-hour session meter and your weekly meter. This cannot be undone.')) return;
    button.disabled = true; status.textContent = 'Redeeming...';
    try {
      const response = await fetch('/dashboard/resets/redeem', { method: 'POST', headers: { 'X-BayLeaf-Action': 'allowance-reset' } });
      const body = await response.json();
      if (!response.ok) { status.textContent = body.message || 'Could not redeem a reset.'; button.disabled = false; return; }
      const left = body.resets ? body.resets.available : null;
      if (body.expiries) document.getElementById('reset-expiries').replaceChildren(...body.expiries.map(at => {
        const item = document.createElement('li'), time = document.createElement('time');
        time.dateTime = at; time.textContent = when(at); item.append('Expires ', time); return item;
      }));
      if (left !== null) document.getElementById('reset-count').textContent = 'You have ' + left + ' allowance ' + (left === 1 ? 'reset' : 'resets') + '.';
      const m = body.meters, line = document.getElementById('reset-meters');
      if (line) line.textContent = 'Now: session ' + money(m.session.used) + ' of ' + money(m.session.limit) + ', week ' + money(m.weekly.used) + ' of ' + money(m.weekly.limit) + '.';
      // Keep the allowance card above in step: a reset closes the session and empties both meters.
      const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
      set('allowanceSessionValue', money(m.session.used) + ' of ' + money(m.session.limit));
      set('allowanceWeekValue', money(m.weekly.used) + ' of ' + money(m.weekly.limit));
      set('allowanceSessionLabel', 'This 5-Hour Session'); set('allowanceWeekLabel', 'This Week');
      if (!m.session.started_at) set('allowanceSessionHint', 'No session is open; your next request starts a 5-hour session. ');
      // The page may have stayed open across Monday 00:00 Pacific.
      const weekResets = document.getElementById('allowanceWeekResets');
      if (weekResets) { weekResets.dateTime = m.weekly.resets_at; weekResets.textContent = new Date(m.weekly.resets_at).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }); }
      // The card could not read the meters when the page loaded; the redemption just did.
      set('allowanceUnavailable', 'This 5-hour session: ' + money(m.session.used) + ' of ' + money(m.session.limit) + '. This week: ' + money(m.weekly.used) + ' of ' + money(m.weekly.limit) + '. Reload the page to see when each resets.');
      // The page does not follow later spending, so a remaining reset needs a reload to redeem.
      status.textContent = 'Reset redeemed. Both meters are empty. ' + (left === 0 ? 'No resets remain.'
        : left === null ? 'Reload the page to see your remaining resets.'
        : left + ' remaining: reload the page to redeem another once you have used your meters.');
    } catch { status.textContent = 'Could not reach BayLeaf. Reload the page to see whether the reset was used.'; button.disabled = false; }
  };
})();
` }} />
    </section>
  );
};
