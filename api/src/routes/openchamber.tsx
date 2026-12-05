/**
 * OpenChamber extension launcher (issue #192).
 *
 * GitHub strips openchamber:// links from rendered Markdown, so the guide, the
 * dashboard and llms.txt point here for a clickable install button. The page
 * opens one fixed deep link (OPENCHAMBER_INSTALL_LINK) and reads nothing from
 * the request: no query parameter, path segment or header chooses a target, so
 * this is not an open redirect or a generic deep-link launcher. It is a plain
 * link, not a redirect, so the visitor always sees the explanation first.
 *
 * Browser-facing and hidden from the OpenAPI spec. No arrival script, cookie or
 * storage: visiting it records nothing beyond ordinary request handling.
 *
 * The page embeds a short walkthrough video served from R2 (DOCS_MEDIA) on this
 * origin, so the CSP needs only 'self' for media and images. /media serves the
 * three exact objects named by OPENCHAMBER_VIDEO and nothing else in the bucket.
 * The video is authored and published by api/media/openchamber-walkthrough/,
 * whose manifest.json supplies the transcript, length and size shown here.
 */

import { OpenAPIHono } from '@hono/zod-openapi';
import type { FC } from 'hono/jsx';
import type { AppEnv } from '../types';
import { BaseLayout, btnStyle, cardStyle, copyBoxStyle, renderPage } from '../templates/layout';
import {
  OPENCHAMBER_EXTENSION_REPO,
  OPENCHAMBER_EXTENSION_ZIP,
  OPENCHAMBER_INSTALL_LINK,
  OPENCHAMBER_MIN_VERSION,
  OPENCHAMBER_VIDEO,
} from '../constants';
import { parseRange } from './hf';
import walkthrough from '../../media/openchamber-walkthrough/manifest.json';

export const openchamberRoutes = new OpenAPIHono<AppEnv>();

const STEP_BY_STEP = 'https://github.com/bayleaf-ucsc/bayleaf/blob/main/OPENCHAMBER.md';

const VIDEO = `/media/${OPENCHAMBER_VIDEO}`;
const MEDIA_TYPES: Record<string, string> = { mp4: 'video/mp4', vtt: 'text/vtt; charset=utf-8', jpg: 'image/jpeg' };

// The text alternative to the video: its narration, the same words as the VTT,
// one paragraph per section. publish.sh writes it with each new render.
const TRANSCRIPT: string[] = walkthrough.transcript;
const seconds = walkthrough.published.duration_s;
const VIDEO_LENGTH = seconds < 90 ? `${Math.round(seconds)}-second` : `${Math.round(seconds / 60)}-minute`;
const VIDEO_MB = (walkthrough.published.mp4.bytes / 1e6).toFixed(1);

// Progressive enhancement: without JavaScript the copy buttons stay hidden and
// the values remain selectable text. The CSP admits this script by hash only.
const COPY_SCRIPT = `
document.querySelectorAll('[data-copy]').forEach(function (button) {
  button.parentElement.hidden = false;
  button.addEventListener('click', function () {
    var source = document.getElementById(button.getAttribute('data-copy'));
    var status = button.parentElement.querySelector('[role=status]');
    function report(message) { status.textContent = message; }
    if (!navigator.clipboard) return report('Copying is unavailable here. Select the text and copy it instead.');
    navigator.clipboard.writeText(source.textContent).then(
      function () { report('Copied.'); },
      function () { report('Copying failed. Select the text and copy it instead.'); });
  });
});
`;

let scriptHash: Promise<string> | undefined;
function copyScriptHash(): Promise<string> {
  scriptHash ??= crypto.subtle.digest('SHA-256', new TextEncoder().encode(COPY_SCRIPT)).then((digest) =>
    `'sha256-${btoa(String.fromCharCode(...new Uint8Array(digest)))}'`);
  return scriptHash;
}

const valueStyle = 'display: block; margin: 0.5rem 0; padding: 0.5rem 0.75rem; background: #f4f4f4; border: 1px solid #767676; border-radius: 4px; word-break: break-all; user-select: all;';

const CopyableValue: FC<{ id: string; label: string; value: string }> = ({ id, label, value }) => (
  <>
    <code id={id} style={valueStyle}>{value}</code>
    <p hidden style="margin: 0 0 1rem 0;">
      <button type="button" class={copyBoxStyle} data-copy={id}>
        Copy {label}
      </button>
      <span role="status" class="copy-hint"></span>
    </p>
  </>
);

const OpenChamberPage: FC = () => (
  <BaseLayout title="Add BayLeaf to OpenChamber">
    <div class={cardStyle} style="background: #eef7ee; border-color: #2d7d46;">
      <h2>Add BayLeaf to OpenChamber</h2>
      <p>
        The <a href={OPENCHAMBER_EXTENSION_REPO}>BayLeaf extension</a> for{' '}
        <a href="https://openchamber.dev/">OpenChamber</a> lets you sign in to BayLeaf with
        your UCSC account, without a terminal. It also hides OpenCode Zen, whose free models
        keep your prompts, and adds a BayLeaf panel and usage display.
      </p>
      <p>
        You need OpenChamber {OPENCHAMBER_MIN_VERSION} or later. OpenChamber's VS Code
        extension and phone app can't load extensions. The extension also offers BayLeaf
        Sealed once you pin its encryption plugin; the setup guide explains how.
      </p>
      <p>
        <a href={OPENCHAMBER_INSTALL_LINK} class={btnStyle}>Add BayLeaf to OpenChamber</a>
      </p>
      <h3>What happens next</h3>
      <ol>
        <li>
          Your browser asks whether to open OpenChamber. Allow it. If nothing happens,
          OpenChamber Desktop may be missing or older than {OPENCHAMBER_MIN_VERSION}. The
          button opens the desktop app; for OpenChamber's web version, use the paste route
          below.
        </li>
        <li>
          OpenChamber opens <strong>Settings</strong>, <strong>Extensions</strong>, with the
          BayLeaf extension's address filled in. Its window may stay behind your browser, so
          switch to it. Leave the other fields as they are and click <strong>Add</strong>.
        </li>
        <li>
          OpenChamber lists what the extension may do and asks before adding it. Read the list,
          then choose <strong>Allow and enable</strong>. Nothing is added until you do.
        </li>
        <li>
          Sign in: in <strong>Settings</strong>, choose <strong>Providers</strong>, then{' '}
          <strong>Connect provider</strong>, search for BayLeaf, and click{' '}
          <strong>Connect</strong> beside <em>Sign in with UCSC</em>. In your browser, approve
          only if the request code matches the one OpenChamber shows; otherwise click Deny. You don't need to restart OpenChamber. Keep Settings open until the
          sign-in finishes: closing it cancels the sign-in. If BayLeaf isn't listed right after
          you allowed the extension, close Settings and open it again.
        </li>
      </ol>
    </div>

    <div class={cardStyle} id="video">
      <h2>Watch it first</h2>
      <p id="video-about">
        A {VIDEO_LENGTH} video of the whole setup on a Mac, with captions: adding the
        extension, signing in with your UCSC account, and checking that BayLeaf is connected.
      </p>
      <video controls preload="metadata" poster={`${VIDEO}.jpg`} width="1920" height="1080"
        style="width: 100%; height: auto; background: #000;" aria-describedby="video-about">
        <source src={`${VIDEO}.mp4`} type="video/mp4" />
        <track kind="captions" src={`${VIDEO}.vtt`} srclang="en" label="English" default />
        <a href={`${VIDEO}.mp4`}>Download the video (MP4, {VIDEO_MB} MB)</a>.
      </video>
      <details>
        <summary>Transcript</summary>
        {TRANSCRIPT.map((line) => <p>{line}</p>)}
      </details>
    </div>

    <div class={cardStyle}>
      <h2>Other ways to add it</h2>
      <h3>Copy the install link</h3>
      <p>
        Paste this into your browser's address bar and press Enter. If your browser searches
        for it instead of opening OpenChamber, use the next way.
      </p>
      <CopyableValue id="install-link" label="install link" value={OPENCHAMBER_INSTALL_LINK} />
      <h3>Paste the address into OpenChamber</h3>
      <ol>
        <li>Open OpenChamber's <strong>Settings</strong> (the gear in the bottom-left corner) and choose <strong>Extensions</strong>.</li>
        <li>Click <strong>Add extension</strong> and paste this address:</li>
      </ol>
      <CopyableValue id="extension-address" label="extension address" value={OPENCHAMBER_EXTENSION_ZIP} />
      <p>
        Leave everything else as it is, click <strong>Add</strong>, and continue from step 3
        above.
      </p>
    </div>

    <div class={cardStyle}>
      <h2>More information</h2>
      <ul>
        <li>
          <a href={OPENCHAMBER_EXTENSION_REPO}>The extension's source</a>: its README lists
          what it runs on your computer and every request it sends.
        </li>
        <li>
          <a href={STEP_BY_STEP}>Connecting OpenChamber to BayLeaf</a>: every step, with
          screenshots, plus updating, signing out and troubleshooting.
        </li>
        <li>
          Using OpenCode in a terminal, or OpenChamber older than {OPENCHAMBER_MIN_VERSION}? Run{' '}
          <code>opencode auth login https://api.bayleaf.dev</code> instead; see{' '}
          <a href="/llms.txt">llms.txt</a>.
        </li>
      </ul>
      <p>
        This page always installs the same extension, from BayLeaf's own release. It has no
        tracking script and stores nothing about you.
      </p>
    </div>
    <script dangerouslySetInnerHTML={{ __html: COPY_SCRIPT }} />
  </BaseLayout>
);

/** GET /openchamber - fixed-target launcher for the BayLeaf OpenChamber extension */
openchamberRoutes.get('/openchamber', async (c) => {
  c.header('Cache-Control', 'public, max-age=300');
  c.header('Referrer-Policy', 'no-referrer');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Content-Security-Policy', `default-src 'none'; style-src 'unsafe-inline'; script-src ${await copyScriptHash()}; ` +
    "img-src 'self'; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
  return renderPage(c, <OpenChamberPage />);
});

openchamberRoutes.get('/openchamber/', (c) => c.redirect('/openchamber', 301));

/** GET|HEAD /media/<OPENCHAMBER_VIDEO>.{mp4,vtt,jpg} - the walkthrough's video, captions and poster */
openchamberRoutes.on(['GET', 'HEAD'], '/media/*', async (c) => {
  const path = new URL(c.req.url).pathname;
  const ext = path.startsWith(`${VIDEO}.`) ? path.slice(VIDEO.length + 1) : '';
  const bucket = c.env.DOCS_MEDIA;
  if (!Object.hasOwn(MEDIA_TYPES, ext) || !bucket) return c.text('Not found', 404);
  const key = `${OPENCHAMBER_VIDEO}.${ext}`;
  const meta = await bucket.head(key);
  if (!meta) return c.text('Not found', 404);

  const headers: Record<string, string> = {
    'Content-Type': MEDIA_TYPES[ext], 'Accept-Ranges': 'bytes', ETag: meta.httpEtag,
    'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin', 'Content-Security-Policy': "default-src 'none'; sandbox",
  };
  const ifNoneMatch = c.req.header('If-None-Match');
  if (ifNoneMatch && ifNoneMatch.split(',').map((t) => t.trim().replace(/^W\//, '')).some((t) => t === meta.httpEtag || t === '*')) {
    return new Response(null, { status: 304, headers });
  }
  // Ranges apply to GET only (HEAD reports the whole file), and only in bytes:
  // another unit is ignored, as RFC 9110 requires. A 416 is per-request, never cached.
  const rangeHeader = c.req.method === 'GET' ? c.req.header('Range') : undefined, ifRange = c.req.header('If-Range');
  const range = rangeHeader?.trim().startsWith('bytes=') && (!ifRange || ifRange === meta.httpEtag)
    ? parseRange(rangeHeader, meta.size) : undefined;
  if (range === null) {
    return new Response(null, { status: 416, headers: { ...headers, 'Cache-Control': 'no-store', 'Content-Range': `bytes */${meta.size}` } });
  }
  if (range) headers['Content-Range'] = `bytes ${range.start}-${range.end}/${meta.size}`;
  headers['Content-Length'] = String(range ? range.end - range.start + 1 : meta.size);
  if (c.req.method === 'HEAD') return new Response(null, { status: 200, headers });

  const object = await bucket.get(key, range ? { range: { offset: range.start, length: range.end - range.start + 1 } } : undefined);
  if (!object) return c.text('Not found', 404);
  return new Response(object.body, { status: range ? 206 : 200, headers });
});
