/**
 * Dashboard Page Component (hono/jsx)
 */

import type { FC } from 'hono/jsx';
import type { Session, UserKeyRow, OpenRouterKey } from '../types';
import type { SandboxInfo } from '../daytona';
import type { TinfoilBillingUsage } from '../tinfoil';
import { TemporaryInferenceTokens } from './grants';
import { AllowanceResetsCard } from './resets';
import type { MeterView } from '../allowances';
import { usd } from './money';

export interface ResetsView { available: number; expiries: string[]; meters: MeterView | null; covers: string }
/** The account's dollar meters, present only with dollar allowances on (issue #194). */
export interface AllowanceView { meters: MeterView | null; covers: string; concurrency: number | null }
import { RoomsCard } from './rooms';
import {
  BaseLayout,
  RecommendedModelHint,
  CodingAgentCard,
  OpenCodeQuickstartCard,
  cardStyle,
  btnStyle,
  btnDangerStyle,
  copyBoxStyle,
  statsStyle,
  statStyle,
  statValueStyle,
  statLabelStyle,
} from './layout';

// ── Helpers ──────────────────────────────────────────────────────

/** Format a duration from a date to now as a human-readable string. */
function timeSince(date: Date): string {
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);

  if (seconds < 60) return '<1m';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  const days = Math.floor(seconds / 86400);
  if (days === 1) return '1d';
  if (days < 30) return `${days}d`;
  return `${Math.floor(days / 30)}mo`;
}

// ── Sub-components ───────────────────────────────────────────────

/** Per-backend daily-request view model for the LLM card. */
export interface AltBackendUsage {
  /** Human-readable backend label, e.g. "Google Vertex AI". */
  label: string;
  /** Today's request count (0 when the stored counter date is stale). */
  count: number;
  /** Per-key daily request limit. */
  limit: number;
}

const KeyCard: FC<{ hasKey: boolean }> = ({ hasKey }) => {
  if (hasKey) {
    return (
      <div class={cardStyle} id="keyCard">
        <h2>Your API Key</h2>
        <div id="keyDisplaySlot" />
        <p style="margin-top: 0.5rem; font-size: 0.9em; color: #555;">
          This key works for inference and the sandbox API. Campus Pass does not
          include sandbox access.
        </p>
        <button type="button" class={btnDangerStyle} style="margin-top: 0.75rem;" onclick="revokeKey()">Revoke this API key</button>
        <p>Sandbox access is separate. Manage it in <a href="https://sandbox.bayleaf.dev/">BayLeaf Sandboxes</a>.</p>
      </div>
    );
  }
  return (
    <div class={cardStyle} id="keySection">
      <h2>Get Your API Key</h2>
      <p>You don't have an API key yet. Create one to start using the BayLeaf API.</p>
      <button type="button" class={btnStyle} onclick="createKey()">Create API Key</button>
    </div>
  );
};

/**
 * The account's 5-hour session and weekly dollar meters (issue #194). Shown to
 * every keyed account while allowances are on, so the provider readings on the
 * cards below are never mistaken for the limit. Null meters are unknown, not
 * used up.
 */
const AllowanceCard: FC<AllowanceView> = ({ meters, covers, concurrency }) => (
  <div class={cardStyle} id="allowanceCard">
    <h2>Your Inference Allowance</h2>
    <p>
      {covers} share one allowance, counted in dollars: allowance units, not a bill. Each request is
      charged its actual provider price after it ends, so cheaper models go further.
    </p>
    {meters ? <>
      <div class={statsStyle}>
        <div class={statStyle}>
          <div class={statValueStyle} id="allowanceSessionValue">{usd(meters.session.used)} of {usd(meters.session.limit)}</div>
          <div class={statLabelStyle} id="allowanceSessionLabel">This 5-Hour Session{meters.session.status === 'exhausted' ? ' (used up)' : ''}</div>
        </div>
        <div class={statStyle}>
          <div class={statValueStyle} id="allowanceWeekValue">{usd(meters.weekly.used)} of {usd(meters.weekly.limit)}</div>
          <div class={statLabelStyle} id="allowanceWeekLabel">This Week{meters.weekly.status === 'exhausted' ? ' (used up)' : ''}</div>
        </div>
      </div>
      <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
        <span id="allowanceSessionHint">{meters.session.resets_at
          ? <>The session resets <time class="allowanceTime" datetime={meters.session.resets_at}>{meters.session.resets_at}</time>. </>
          : <>No session is open; your next request starts a 5-hour session. </>}</span>
        The week resets Monday 00:00 Pacific time
        (<time class="allowanceTime" id="allowanceWeekResets" datetime={meters.weekly.resets_at}>{meters.weekly.resets_at}</time>).
        Costs post after a response ends (standard models about 90 seconds later, Sealed a few seconds
        later), so a meter can end over its limit by the cost of requests already running or just finished.
        BayLeaf reads your key's running total rather than a separate cost for each request, so near a
        session's end or Monday 00:00 Pacific a small amount can count in the neighboring session or week,
        or in neither; it is never counted twice.
      </p>
    </> : (
      <p id="allowanceUnavailable">Your meters cannot be read right now. That does not mean your allowance is used up; reload to try again.</p>
    )}
    <p style="font-size: 0.85em; color: #555;">
      {concurrency ? `Up to ${concurrency} requests can run at once. ` : ''}The amounts may change. Allowance resets and
      increased limits are <a href="https://github.com/bayleaf-ucsc/bayleaf/blob/main/SUPPORT.md" style="color: #2a5298;">available upon request</a>.
    </p>
    <script dangerouslySetInnerHTML={{ __html: `
(() => {
  for (const t of document.querySelectorAll('#allowanceCard time.allowanceTime'))
    t.textContent = new Date(t.dateTime).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
})();
` }} />
  </div>
);

const StandardLlmCard: FC<{ orKey: OpenRouterKey; recommendedModel: string; altBackendUsage: AltBackendUsage[]; metered?: boolean }> = ({ orKey, recommendedModel, altBackendUsage, metered = false }) => {
  const remaining = orKey.limit_remaining?.toFixed(4) ?? 'N/A';
  const limitDisplay = orKey.limit != null ? `$${orKey.limit.toFixed(2)}` : 'unlimited';

  return (
    <div class={cardStyle}>
      <h2>Standard LLM Inference</h2>
      <p>OpenAI-compatible chat completions and responses API, proxied through BayLeaf. We retain no copy of your prompts or completions and have no standing access to your request content in flight: only request metadata (model, token counts, timestamps) is observable. Upstream inference is restricted to zero-data-retention (ZDR) providers.</p>
      
      <h3 style="margin-top: 1.5rem; margin-bottom: 0.75rem; font-size: 1.1em; color: #444;">OpenRouter (Any Provider)</h3>
      {metered ? <>
        <div class={statsStyle}>
          <div class={statStyle}>
            <div class={statValueStyle}>${orKey.usage_daily.toFixed(4)}</div>
            <div class={statLabelStyle}>Today (UTC)</div>
          </div>
          <div class={statStyle}>
            <div class={statValueStyle}>${orKey.usage_monthly.toFixed(4)}</div>
            <div class={statLabelStyle}>This Month</div>
          </div>
        </div>
        <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
          OpenRouter-reported spend on your key. Your allowance above is the limit; the key's own cap
          ({limitDisplay}) is only a backstop.
        </p>
      </> : <>
      <div class={statsStyle}>
        <div class={statStyle}>
          <div class={statValueStyle}>${orKey.usage_daily.toFixed(4)}</div>
          <div class={statLabelStyle}>Today's Usage</div>
        </div>
        <div class={statStyle}>
          <div class={statValueStyle}>${remaining}</div>
          <div class={statLabelStyle}>Remaining Today</div>
        </div>
        <div class={statStyle}>
          <div class={statValueStyle}>${orKey.usage_monthly.toFixed(4)}</div>
          <div class={statLabelStyle}>This Month</div>
        </div>
      </div>
      <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
        Daily limit: {limitDisplay}. Resets <span class="resetHint">at midnight UTC</span>.
      </p>
      </>}

      {altBackendUsage.map((b) => (
        <>
          <h3 style="margin-top: 1.5rem; margin-bottom: 0.75rem; font-size: 1.1em; color: #444;">{b.label}</h3>
          <div class={statsStyle}>
            <div class={statStyle}>
              <div class={statValueStyle}>{b.count}</div>
              <div class={statLabelStyle}>Today's Requests</div>
            </div>
            <div class={statStyle}>
              <div class={statValueStyle}>{Math.max(0, b.limit - b.count)}</div>
              <div class={statLabelStyle}>Remaining Today</div>
            </div>
            <div class={statStyle}>
              <div class={statValueStyle}>{b.limit}</div>
              <div class={statLabelStyle}>Daily Limit</div>
            </div>
          </div>
          <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
            Resets <span class="resetHint">at midnight UTC</span>.
          </p>
        </>
      ))}

      {!metered && <p style="margin-top: 1.5rem; font-size: 0.85em; color: #555;">
        Increased limits are <a href="https://github.com/bayleaf-ucsc/bayleaf/blob/main/SUPPORT.md" style="color: #2a5298;">available upon request</a>.
      </p>}
      <details style="margin-top: 1rem;">
        <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Quick start</summary>
        <div style="margin-top: 0.75rem;">
          <p><strong>Endpoint:</strong></p>
          <button type="button" class={copyBoxStyle} onclick="copyToClipboard(this)">
            <code>https://api.bayleaf.dev/v1</code>
            <span class="copy-hint">Click to copy</span>
          </button>
          <p style="margin-top: 1rem;"><strong>Example:</strong></p>
          <pre><code>{`curl https://api.bayleaf.dev/v1/chat/completions \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "model": "${recommendedModel}",
    "messages": [{"role": "user", "content": "Hello!"}]
  }'`}</code></pre>
          <RecommendedModelHint model={recommendedModel} />
        </div>
      </details>
      <details style="margin-top: 1rem;" id="modelsDetails" ontoggle="loadModels(this)">
        <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Available models</summary>
        <div style="margin-top: 0.75rem; max-height: 400px; overflow-y: auto; border: 1px solid #ddd; border-radius: 4px; padding: 0.5rem; background: #fafafa;">
          <div id="modelsLoading">Loading models...</div>
          <ul id="modelsList" style="list-style: none; margin: 0; padding: 0; display: none; font-family: monospace; font-size: 0.9em;">
          </ul>
        </div>
      </details>
    </div>
  );
};

export interface SealedUsage {
  count: number;
  limit: number;
  hasProviderKey: boolean;
  today: TinfoilBillingUsage | null;
  month: TinfoilBillingUsage | null;
}

const SealedLlmCard: FC<{ recommendedModel: string; usage?: SealedUsage; metered?: boolean }> = ({ recommendedModel, usage, metered = false }) => {
  return (
    <div class={cardStyle} style="background: #f2f7f8; border-color: #26616d;">
      <h2>Sealed LLM Inference</h2>
      <p>
        Hardware-attested confidential inference through Tinfoil. A compatible client verifies the
        enclave and encrypts each request and response at the application layer. BayLeaf carries the
        encrypted traffic but does not possess the enclave-bound key required to read it. Plaintext
        requests are rejected rather than downgraded.
      </p>
      <p style="font-size: 0.9em; color: #555;">
        This protects message content, not metadata. BayLeaf still sees your identity, timing, byte
        sizes, request counts, spend, and non-streaming token usage.
      </p>
      {usage && <>
        {!metered && <>
        <div class={statsStyle}>
          <div class={statStyle}>
            <div class={statValueStyle}>{usage.count}</div>
            <div class={statLabelStyle}>Today's Requests</div>
          </div>
          <div class={statStyle}>
            <div class={statValueStyle}>{Math.max(0, usage.limit - usage.count)}</div>
            <div class={statLabelStyle}>Requests Remaining Today</div>
          </div>
          <div class={statStyle}>
            <div class={statValueStyle}>{usage.limit}</div>
            <div class={statLabelStyle}>Daily Request Limit</div>
          </div>
        </div>
        <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
          Resets <span class="resetHint">at midnight UTC</span>. Sealed is limited by requests, not a dollar budget.
        </p>
        </>}
        <h3 style="margin-top: 1.5rem; margin-bottom: 0.75rem; font-size: 1.1em; color: #444;">Tinfoil Usage</h3>
        {usage.hasProviderKey ? <>
          <div class={statsStyle}>
            <div class={statStyle}>
              <div class={statValueStyle}>{usage.today ? `$${usage.today.cost.toFixed(4)}` : 'Unavailable'}</div>
              <div class={statLabelStyle}>Today's Spend</div>
            </div>
            <div class={statStyle}>
              <div class={statValueStyle}>{usage.month ? `$${usage.month.cost.toFixed(4)}` : 'Unavailable'}</div>
              <div class={statLabelStyle}>This Month's Spend</div>
            </div>
            <div class={statStyle}>
              <div class={statValueStyle}>{usage.today ? (usage.today.prompt_tokens + usage.today.completion_tokens).toLocaleString('en-US') : 'Unavailable'}</div>
              <div class={statLabelStyle}>Today's Tokens</div>
            </div>
          </div>
          <p style="margin-top: 0.5rem; font-size: 0.85em; color: #555;">
            Tinfoil-reported billing metadata for your current Sealed key, including streaming.
            Calendar periods use UTC; recent usage may take a moment to appear. Reload to refresh.
            {metered ? ' Your allowance card above is the limit.' : ''}
            {!usage.today || !usage.month ? (metered ? ' Some billing usage is unavailable.' : ' Some billing usage is unavailable; your request allowance is still shown above.') : ''}
          </p>
        </> : <p>No Tinfoil key has been provisioned yet. Billing usage becomes available after your first Sealed request.</p>}
      </>}
      <p style="margin-top: 1rem;">
        Sealed uses the same BayLeaf API key as the standard path, but requires an EHBP-compatible
        client such as the Tinfoil Python SDK. Generic OpenAI clients cannot use this endpoint safely.
      </p>
      <details style="margin-top: 1rem;">
        <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Quick start</summary>
        <div style="margin-top: 0.75rem;">
          <p><strong>Python:</strong></p>
          <pre><code>{`from tinfoil import TinfoilAI

client = TinfoilAI(
    api_key="YOUR_API_KEY",
    base_url="https://api.bayleaf.dev/sealed/v1/",
    attestation_bundle_url="https://api.bayleaf.dev/sealed",
)

response = client.chat.completions.create(
    model="${recommendedModel}",
    messages=[{"role": "user", "content": "Hello!"}],
)
print(response.choices[0].message.content)`}</code></pre>
          <p style="margin-top: 0.75rem; font-size: 0.9em; color: #555;">
            Install with <code>pip install tinfoil</code>.
          </p>
        </div>
      </details>
      <details style="margin-top: 1rem;" id="sealedModelsDetails" ontoggle="loadSealedModels(this)">
        <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Available models</summary>
        <div style="margin-top: 0.75rem; max-height: 400px; overflow-y: auto; border: 1px solid #ddd; border-radius: 4px; padding: 0.5rem; background: #fafafa;">
          <div id="sealedModelsLoading">Loading models...</div>
          <ul id="sealedModelsList" style="list-style: none; margin: 0; padding: 0; display: none; font-family: monospace; font-size: 0.9em;">
          </ul>
        </div>
      </details>
    </div>
  );
};

const SandboxCard: FC<{ sandboxInfo: SandboxInfo | null }> = ({ sandboxInfo }) => {
  const state = sandboxInfo?.state ?? null;
  const stateLabel = state
    ? state.charAt(0).toUpperCase() + state.slice(1)
    : 'None';
  const stateColor = state === 'started' ? '#2d7d46'
    : state === 'stopped' || state === 'paused' ? '#7a5a00'
    : state === 'archived' ? '#3a6fb5'
    : state === 'error' ? '#c41e3a'
    : '#555';

  return (
    <div class={cardStyle} id="sandbox">
      <h2>Your sandbox</h2>
      <p>Your files and coding workspace, shared with BayLeaf Chat.</p>
      <p>Set up and open managed services in the <a href="https://sandbox.bayleaf.dev/">Sandboxes dashboard</a>.</p>
      <div class={statsStyle}>
        <div class={statStyle}>
          <div class={statValueStyle} style={`color: ${stateColor}`}>{stateLabel}</div>
          <div class={statLabelStyle}>Status</div>
        </div>
        {sandboxInfo?.cpu != null && (
          <div class={statStyle}>
            <div class={statValueStyle}>{sandboxInfo.reservedCpu != null && sandboxInfo.reservedCpu !== sandboxInfo.cpu
              ? `${sandboxInfo.reservedCpu}–${sandboxInfo.cpu}` : sandboxInfo.cpu}</div>
            <div class={statLabelStyle}>vCPU</div>
          </div>
        )}
        {sandboxInfo?.memory != null && (
          <div class={statStyle}>
            <div class={statValueStyle}>{sandboxInfo.memory} GB</div>
            <div class={statLabelStyle}>RAM</div>
          </div>
        )}
        {sandboxInfo?.disk != null && (
          <div class={statStyle}>
            <div class={statValueStyle}>{sandboxInfo.disk} GB</div>
            <div class={statLabelStyle}>Disk</div>
          </div>
        )}
        {sandboxInfo?.createdAt && (
          <div class={statStyle}>
            <div class={statValueStyle}>{timeSince(new Date(sandboxInfo.createdAt))}</div>
            <div class={statLabelStyle}>Age</div>
          </div>
        )}
      </div>
      {sandboxInfo ? (
        <div style="margin-top: 1rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
          <button type="button" class={btnStyle} id="pokeBtn" onclick="pokeSandbox()">{state === 'started' ? 'Keep Alive' : 'Wake'}</button>
          {state === 'started' && (
            <button type="button" class={btnStyle} onclick="standbySandbox('pause')">Pause</button>
          )}
          {(state === 'started' || state === 'paused') && (
            <button type="button" class={btnStyle} onclick="standbySandbox('stop')">Stop</button>
          )}
          <button type="button" class={btnDangerStyle} onclick="deleteSandbox()">Delete Sandbox</button>
        </div>
      ) : null}
      {sandboxInfo ? (
        <p id="sandboxStandbyStatus" role="status" aria-live="polite" style="margin-top: 0.5rem; font-size: 0.9em; color: #555;">
          Pause freezes work and keeps everything. Stop keeps files but ends running apps and memory;
          waking it again is a fresh boot, which can fix a stuck sandbox without deleting it.
        </p>
      ) : (
        <p style="margin-top: 0.75rem; color: #555; font-size: 0.9em;">
          A sandbox will be created automatically on your first <code>POST /sandbox/exec</code> request.
        </p>
      )}
      <details id="sandboxAccess" style="margin-top: 1rem;">
        <summary style="cursor: pointer; color: #006aad;">Sandbox API credential</summary>
        <p style="margin-top: 0.75rem; color: #555; font-size: 0.9em;">
          Managed apps in your sandbox use their own credential, held by Daytona, to reach BayLeaf. It shares your allowances. Revoking your API key above does not affect it. Revoking it here stops managed apps from reaching BayLeaf until you set them up again.
        </p>
        <div style="margin-top: 0.5rem; display: flex; gap: 0.5rem; flex-wrap: wrap;">
          <button type="button" class={btnStyle} onclick="rotateSandboxAccess()">Rotate credential</button>
          <button type="button" class={btnDangerStyle} onclick="revokeSandboxAccess()">Revoke sandbox access</button>
        </div>
        <p id="sandboxAccessStatus" role="status" aria-live="polite" style="margin-top: 0.5rem; font-size: 0.9em;"></p>
      </details>
      <details style="margin-top: 1rem;">
        <summary style="cursor: pointer; color: #006aad;">Use the sandbox API</summary>
        <div style="margin-top: 0.75rem;">
          <p><strong>Run a command:</strong></p>
          <pre><code>{`curl https://api.bayleaf.dev/sandbox/exec \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"command": "echo hello"}'`}</code></pre>
          <p style="margin-top: 0.75rem;"><strong>Upload a file:</strong></p>
          <pre><code>{`curl https://api.bayleaf.dev/sandbox/files/home/daytona/workspace/hello.txt \\
  -X PUT \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  --data-binary "Hello, world!"`}</code></pre>
          <p style="margin-top: 0.75rem;"><strong>Download a file:</strong></p>
          <pre><code>{`curl https://api.bayleaf.dev/sandbox/files/home/daytona/workspace/hello.txt \\
  -H "Authorization: Bearer YOUR_API_KEY"`}</code></pre>
          <p style="margin-top: 0.75rem; font-size: 0.9em; color: #555;">
            {sandboxInfo?.idlePauseMinutes != null
              ? `Your sandbox pauses after ${sandboxInfo.idlePauseMinutes} minutes idle. Files and processes are kept; work resumes when the sandbox wakes.`
              : (sandboxInfo?.autoStopInterval ?? 0) > 0
                ? `This sandbox stops after ${sandboxInfo?.autoStopInterval} minutes idle. Stopping ends processes and keeps files.`
                : 'New sandboxes pause after about an hour idle, preserving files and processes. An explicit stop ends processes and keeps files.'}
          </p>
        </div>
      </details>
    </div>
  );
};

const GwsCard: FC = () => (
  <div class={cardStyle} style="background: #f0f7f0; border-color: #2d7d46;">
    <h2>Google Workspace CLI</h2>
    <p>
      Access Drive, Gmail, Calendar, Sheets, and other Google Workspace services from your
      terminal or coding agent, authenticated as your UCSC account.
    </p>
    <details style="margin-top: 1rem;">
      <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Setup instructions</summary>
      <div style="margin-top: 0.75rem;">
        <p><strong>1. Install:</strong></p>
        <pre><code>brew install googleworkspace-cli</code></pre>
        <p style="margin-top: 0.75rem;"><strong>2. Download credentials:</strong></p>
        <pre><code>{`mkdir -p ~/.config/gws
curl -s https://api.bayleaf.dev/docs/gws-oauth-client.json \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -o ~/.config/gws/client_secret.json`}</code></pre>
        <p style="margin-top: 0.75rem;"><strong>3. Authenticate (one-time, opens browser; pick your account there):</strong></p>
        <pre><code>gws auth login --full</code></pre>
        <p style="margin-top: 0.75rem;"><strong>4. Verify with a read-only Gmail request:</strong></p>
        <pre><code>{`gws gmail users messages list --params \\
  '{"userId":"me","maxResults":5,"q":"in:inbox"}'`}</code></pre>
        <p style="margin-top: 0.75rem; font-size: 0.9em; color: #555;">
          BayLeaf's shared Google Cloud project supplies API capacity. Your OAuth token still
          controls access to your own Workspace data.
        </p>
        <p style="margin-top: 0.75rem; font-size: 0.9em; color: #555;">
          Or hand the full setup guide to your coding agent (GWS setup is included):
        </p>
        <p style="margin: 0.25rem 0 0 0;">
          <a href="/llms.txt" target="_blank" style="font-weight: 500;">
            https://api.bayleaf.dev/llms.txt
          </a>
        </p>
      </div>
    </details>
  </div>
);

const WebCard: FC = () => (
  <div class={cardStyle} style="background: #f0f0ff; border-color: #4a4aad;">
    <h2>Web Search & Fetch</h2>
    <p>
      Search the web and extract page content via the API, powered by Tavily.
    </p>
    <details style="margin-top: 1rem;">
      <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Quick start</summary>
      <div style="margin-top: 0.75rem;">
        <p><strong>Search:</strong></p>
        <pre><code>{`curl https://api.bayleaf.dev/web/search \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"query": "UC Santa Cruz", "max_results": 5}'`}</code></pre>
        <p style="margin-top: 0.75rem;"><strong>Fetch page content:</strong></p>
        <pre><code>{`curl https://api.bayleaf.dev/web/fetch \\
  -H "Authorization: Bearer YOUR_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"urls": "https://example.com", "format": "markdown"}'`}</code></pre>
      </div>
    </details>
  </div>
);

const CanvasCard: FC = () => (
  <div class={cardStyle} style="background: #fff7f0; border-color: #c45a20;">
    <h2>Canvas LMS</h2>
    <p>
      Give your coding agent access to your Canvas courses, assignments, grades, and announcements
      via the <code>canvaslms</code> CLI.
    </p>
    <details style="margin-top: 1rem;">
      <summary style="cursor: pointer; color: #006aad; font-weight: 500;">Setup instructions</summary>
      <div style="margin-top: 0.75rem;">
        <p><strong>1. Generate a Canvas access token:</strong></p>
        <p style="font-size: 0.9em; color: #555;">
          Go to <a href="https://canvas.ucsc.edu/profile/settings" target="_blank">Canvas &rarr; Profile &rarr; Settings</a>,
          scroll to "Approved Integrations", and click <strong>New Access Token</strong>.
          Copy the token (it is only shown once). This is separate from your BayLeaf API key.
        </p>
        <p style="margin-top: 0.75rem;"><strong>2. Install the CLI:</strong></p>
        <pre><code>{`pipx install canvaslms
pipx inject canvaslms cryptography`}</code></pre>
        <p style="margin-top: 0.75rem;"><strong>3. Log in (interactive, stores credentials):</strong></p>
        <pre><code>canvaslms login</code></pre>
        <p style="font-size: 0.9em; color: #555; margin-top: 0.5rem;">
          Enter <code>canvas.ucsc.edu</code> as the hostname and paste your token.
          Credentials are stored in your system keyring (or a config file as fallback).
        </p>
        <p style="margin-top: 0.75rem;"><strong>4. Verify:</strong></p>
        <pre><code>canvaslms courses -i</code></pre>
        <p style="margin-top: 0.75rem; font-size: 0.9em; color: #555;">
          Or hand the full details to your coding agent (Canvas setup is included):
        </p>
        <p style="margin: 0.25rem 0 0 0;">
          <a href="/llms.txt" target="_blank" style="font-weight: 500;">
            https://api.bayleaf.dev/llms.txt
          </a>
        </p>
      </div>
    </details>
  </div>
);

// ── Dashboard Scripts ────────────────────────────────────────────

const DashboardScripts: FC<{ bayleafToken: string }> = ({ bayleafToken }) => (
  <script dangerouslySetInnerHTML={{
    __html: `
      // JSON.stringify is defensive: bayleafToken is server-generated by
      // utils/token.ts (sk-bayleaf- + base64url) and cannot today contain a
      // quote, slash, angle bracket, or newline. The .stringify guarantees
      // safety even if the token format ever changes (e.g. a future
      // randomness layer that happens to produce a script-closing tag by
      // accident) and turns this into syntactically inert JS regardless.
      const BAYLEAF_TOKEN = ${JSON.stringify(bayleafToken)};

      function copyToClipboard(el) {
        const code = el.querySelector('code');
        if (!code) return;
        const text = code.textContent;
        if (!navigator.clipboard) {
          const range = document.createRange();
          range.selectNodeContents(code);
          const sel = window.getSelection();
          sel.removeAllRanges();
          sel.addRange(range);
          document.execCommand('copy');
          sel.removeAllRanges();
        } else {
          navigator.clipboard.writeText(text);
        }
        el.querySelector('.copy-hint').textContent = 'Copied!';
        setTimeout(() => {
          el.querySelector('.copy-hint').textContent = 'Click to copy';
        }, 1200);
      }

      function copyToken() {
        const input = document.getElementById('apiKey');
        navigator.clipboard.writeText(input.value);
        const btn = document.getElementById('copyBtn');
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy'; }, 1200);
      }

      function toggleKeyVisibility() {
        const input = document.getElementById('apiKey');
        const btn = document.getElementById('toggleBtn');
        if (input.type === 'password') {
          input.type = 'text';
          btn.textContent = 'Hide';
        } else {
          input.type = 'password';
          btn.textContent = 'Show';
        }
      }

      async function createKey() {
        const res = await fetch('/key', { method: 'POST' });
        const data = await res.json();
        if (res.ok && data.key) {
          sessionStorage.setItem('newKey', data.key);
          location.reload();
        } else {
          alert(data.error || 'Failed to create key');
        }
      }

      async function revokeKey() {
        if (!confirm('Revoke this API key and its app tokens? Sandbox access will keep working. You can create a new API key afterward.')) return;
        const res = await fetch('/key', { method: 'DELETE' });
        if (res.ok) {
          location.reload();
        } else {
          alert('Failed to revoke key');
        }
      }

      async function deleteSandbox() {
        if (!confirm('Delete your sandbox? All files in it will be permanently lost.')) return;
        const res = await fetch('/sandbox', { method: 'DELETE' });
        if (res.ok) {
          location.reload();
        } else {
          alert('Failed to delete sandbox');
        }
      }

      async function standbySandbox(action) {
        if (action === 'stop' && !confirm('Stop your sandbox? Files and settings are kept. Running apps, processes and memory end for Chat, managed apps and the API. The next use starts it fresh.')) return;
        const status = document.getElementById('sandboxStandbyStatus');
        status.textContent = action === 'stop' ? 'Stopping…' : 'Pausing…';
        try {
          const res = await fetch('/sandbox/' + action, { method: 'POST' });
          const data = await res.json().catch(() => ({}));
          if (res.ok) { location.reload(); return; }
          status.textContent = (data.error && data.error.message) || ('Could not ' + action + ' the sandbox. Refresh and try again.');
        } catch {
          status.textContent = 'Could not reach BayLeaf.';
        }
      }

      async function changeSandboxAccess(action, confirmText) {
        if (confirmText && !confirm(confirmText)) return;
        const status = document.getElementById('sandboxAccessStatus');
        status.textContent = 'Working…';
        try {
          const res = await fetch('/sandbox/browser/access/' + action, {
            method: 'POST',
            headers: { 'X-BayLeaf-Action': 'sandbox-browser' },
          });
          status.textContent = res.ok
            ? (action === 'revoke'
              ? 'Sandbox access revoked. Set up managed apps again to restore it.'
              : 'Credential rotated. Requests may fail for up to 15 seconds while Daytona updates.')
            : 'Could not change sandbox access. Refresh and try again.';
        } catch {
          status.textContent = 'Could not reach BayLeaf.';
        }
      }

      function rotateSandboxAccess() {
        return changeSandboxAccess('rotate', null);
      }

      function revokeSandboxAccess() {
        return changeSandboxAccess('revoke', 'Revoke sandbox API access? Managed apps will stop reaching BayLeaf until you set them up again. Your API key and files are not affected.');
      }

      async function pokeSandbox() {
        const btn = document.getElementById('pokeBtn');
        const original = btn.textContent;
        btn.disabled = true;
        btn.textContent = 'Waking...';
        try {
          const res = await fetch('/sandbox/poke', { method: 'POST' });
          if (!res.ok) throw new Error('poke failed');
          btn.textContent = 'Awake!';
          setTimeout(() => { location.reload(); }, 600);
        } catch (e) {
          btn.textContent = original;
          btn.disabled = false;
          alert('Failed to keep sandbox alive');
        }
      }

      let modelsLoaded = false;
      async function loadModels(detailsEl) {
        if (!detailsEl.open || modelsLoaded) return;
        if (!BAYLEAF_TOKEN) {
          document.getElementById('modelsLoading').textContent = 'Please create an API key first.';
          return;
        }

        try {
          const res = await fetch('/v1/models', {
            headers: { 'Authorization': 'Bearer ' + BAYLEAF_TOKEN }
          });
          if (!res.ok) throw new Error('Failed to fetch models');
          const data = await res.json();

          const list = document.getElementById('modelsList');
          list.innerHTML = '';

          data.data.sort((a, b) => a.id.localeCompare(b.id)).forEach(model => {
            const provider = model.id.split(':')[0];
            const originalId = model.id.substring(provider.length + 1);
            let docsLink = '#';

            if (provider === 'openrouter') {
              docsLink = 'https://openrouter.ai/' + originalId;
            } else if (provider === 'vertex') {
              const publisher = originalId.startsWith('gemini-') ? 'google' : 'google';
              docsLink = 'https://console.cloud.google.com/vertex-ai/publishers/' + publisher + '/model-garden/' + originalId;
            }

            const li = document.createElement('li');
            li.style.padding = '0.2rem 0';

            const a = document.createElement('a');
            a.href = docsLink;
            a.target = '_blank';
            a.style.color = '#006aad';
            a.style.textDecoration = 'none';
            a.textContent = model.id;

            li.appendChild(a);
            list.appendChild(li);
          });

          document.getElementById('modelsLoading').style.display = 'none';
          list.style.display = 'block';
          modelsLoaded = true;
        } catch (e) {
          document.getElementById('modelsLoading').textContent = 'Error loading models: ' + e.message;
        }
      }

      let sealedModelsLoaded = false;
      async function loadSealedModels(detailsEl) {
        if (!detailsEl.open || sealedModelsLoaded) return;

        try {
          const res = await fetch('/sealed/models');
          if (!res.ok) throw new Error('Failed to fetch models');
          const data = await res.json();

          const list = document.getElementById('sealedModelsList');
          list.innerHTML = '';
          data.data.sort((a, b) => a.id.localeCompare(b.id)).forEach(model => {
            const li = document.createElement('li');
            li.style.padding = '0.2rem 0';

            const a = document.createElement('a');
            a.href = 'https://tinfoil.sh/models/' + model.id;
            a.target = '_blank';
            a.style.color = '#006aad';
            a.style.textDecoration = 'none';
            a.textContent = model.id;

            li.appendChild(a);
            list.appendChild(li);
          });

          document.getElementById('sealedModelsLoading').style.display = 'none';
          list.style.display = 'block';
          sealedModelsLoaded = true;
        } catch (e) {
          document.getElementById('sealedModelsLoading').textContent = 'Error loading models: ' + e.message;
        }
      }

      // On page load: localize the reset hint
      (function() {
        const els = document.querySelectorAll('.resetHint');
        if (!els.length) return;
        try {
          const now = new Date();
          const midnightUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
          const h = Math.ceil((midnightUtc.getTime() - now.getTime()) / 3600000);
          const localTime = midnightUtc.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
          const countdown = h === 1 ? 'in ~1 hour' : 'in ~' + h + ' hours';
          els.forEach(el => {
            el.textContent = 'at ' + localTime + ' your time (' + countdown + ')';
          });
        } catch(e) {}
      })();

      // On page load: show key display
      (function() {
        const newKey = sessionStorage.getItem('newKey');
        const displaySlot = document.getElementById('keyDisplaySlot');
        if (!displaySlot) return;

        if (newKey) {
          sessionStorage.removeItem('newKey');
          displaySlot.innerHTML = \`
            <div class="success" style="margin-bottom: 1rem;" role="status" aria-live="polite">
              <strong>Your new API key is ready.</strong>
              <p style="font-size: 0.9em; color: #155724; margin: 0.25rem 0 0 0;">Use the Copy button; the key is hidden to keep it safe during screen sharing.</p>
            </div>
            <form onsubmit="return false" class="key-display" style="margin-bottom: 1rem;">
              <input type="password" value="\${newKey}" id="apiKey" readonly autocomplete="off" aria-label="Your BayLeaf API key (hidden)">
              <button type="button" class="btn copy-btn" id="copyBtn" onclick="copyToken()">Copy</button>
            </form>
          \`;
        } else if (BAYLEAF_TOKEN) {
          displaySlot.innerHTML = \`
            <form onsubmit="return false" class="key-display" style="margin-bottom: 1rem;">
              <input type="password" value="\${BAYLEAF_TOKEN}" id="apiKey" readonly autocomplete="off" aria-label="Your BayLeaf API key (hidden)">
              <button type="button" class="btn copy-btn" id="copyBtn" onclick="copyToken()">Copy</button>
              <button type="button" class="btn copy-btn" id="toggleBtn" onclick="toggleKeyVisibility()" style="right: 4rem;">Show</button>
            </form>
          \`;
        }
      })();
    `,
  }} />
);

// ── DashboardPage ────────────────────────────────────────────────

export const DashboardPage: FC<{
  session: Session;
  row: UserKeyRow | null;
  orKey: OpenRouterKey | null;
  recommendedModel: string;
  sandboxInfo?: SandboxInfo | null;
  gwsEnabled?: boolean;
  sealedEnabled?: boolean;
  sealedUsage?: SealedUsage;
  grantsEnabled?: boolean;
  grantMaxSeconds?: number;
  inboxesEnabled?: boolean;
  roomsEnabled?: boolean;
  sealedRecommendedModel?: string;
  altBackendUsage?: AltBackendUsage[];
  /** Present only with dollar allowances on and at least one active reset. */
  resets?: ResetsView;
  /** Present only with dollar allowances on. */
  allowance?: AllowanceView;
}> = ({ session, row, orKey, recommendedModel, sandboxInfo, gwsEnabled, sealedEnabled, sealedUsage, grantsEnabled, grantMaxSeconds = 3600, inboxesEnabled = false, roomsEnabled = false, sealedRecommendedModel, altBackendUsage, resets, allowance }) => {
  const greeting = session.name
    ? `Welcome, ${session.name} (${session.email})`
    : `Welcome, ${session.email}`;
  const hasKey = !!(row && orKey);

  return (
    <BaseLayout title="Dashboard">
      <p>{greeting} | <a href="/logout">Sign out</a></p>
      <p><a href="https://sandbox.bayleaf.dev/">Sandboxes dashboard</a>: set up and open services in your shared workspace.</p>

      <KeyCard hasKey={hasKey} />

      {allowance && <AllowanceCard {...allowance} />}

      {resets && <AllowanceResetsCard {...resets} />}

      {grantsEnabled && <TemporaryInferenceTokens model={recommendedModel} maxSeconds={grantMaxSeconds} inboxesEnabled={inboxesEnabled} roomsEnabled={roomsEnabled}/>}

      {hasKey && orKey && row && <StandardLlmCard orKey={orKey} recommendedModel={recommendedModel} altBackendUsage={altBackendUsage ?? []} metered={!!allowance} />}

      {row && sealedEnabled && sealedRecommendedModel && <SealedLlmCard recommendedModel={sealedRecommendedModel} usage={sealedUsage} metered={!!allowance} />}

      {(row || sandboxInfo) && <SandboxCard sandboxInfo={sandboxInfo ?? null} />}

      {row && roomsEnabled && <RoomsCard />}

      {hasKey && <WebCard />}

      {hasKey && <OpenCodeQuickstartCard />}

      <CodingAgentCard recommendedModel={recommendedModel} />

      {gwsEnabled && <GwsCard />}

      <CanvasCard />

      <DashboardScripts bayleafToken={row?.bayleaf_token || ''} />
    </BaseLayout>
  );
};
