// Shared instruments for the local accessibility pass (pass.mjs).
//
// Everything here measures; nothing here decides conformance. The instruments
// are: axe-core, a real-keyboard focus walk, the Chromium accessibility tree
// (what the browser hands to assistive technology), and a live-region mutation
// log. The last two are proxies for screen-reader behavior, not observations
// of it: a screen reader chooses what to speak from this material, and that
// choice is exactly what a headless run cannot see.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { bootstrapVerdict, identityVerdict } from './guards.mjs';

export const origin = 'https://chat.bayleaf.dev';
export const axeTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];
const require = createRequire(import.meta.url);
const axeSource = await readFile(require.resolve('axe-core/axe.min.js'), 'utf8');
export const axeVersion = require('axe-core/package.json').version;

const clip = (text, length = 120) => (text ?? '').replace(/\s+/g, ' ').trim().slice(0, length);

// --- Identity: the dedicated non-admin synthetic account only. ---

export async function signIn() {
  const path = process.env.BAYLEAF_PROBE_BOOTSTRAP || new URL('../probe/bootstrap.secrets.json', import.meta.url);
  assert.equal((await stat(path)).mode & 0o077, 0, 'bootstrap credentials must not be group/world accessible');
  const bootstrap = JSON.parse(await readFile(path, 'utf8'));
  // Refuse any account but the documented synthetic one, before any request.
  const file = bootstrapVerdict(bootstrap);
  assert.ok(file.ok, file.reason);
  const response = await fetch(`${origin}/api/v1/auths/signin`, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(20000),
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: bootstrap.email, password: bootstrap.password }),
  });
  assert.equal(response.status, 200, 'signin');
  const identity = await response.json();
  const who = identityVerdict(identity, bootstrap);
  assert.ok(who.ok, who.reason);
  return { token: identity.token, userId: identity.id };
}

export function chatApi(token) {
  return async (path, options = {}) => {
    const response = await fetch(`${origin}${path}`, {
      ...options,
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
    });
    if (response.status !== 200) {
      await response.body?.cancel();
      return { status: response.status };
    }
    return { status: 200, data: await response.json() };
  };
}

// --- axe-core ---

export async function runAxe(page) {
  await page.evaluate(axeSource);
  const result = await page.evaluate(tags => window.axe.run(document, {
    runOnly: { type: 'tag', values: tags }, resultTypes: ['violations', 'incomplete'],
  }), axeTags);
  const brief = rules => rules.map(rule => ({
    id: rule.id,
    impact: rule.impact,
    wcag: rule.tags.filter(tag => /^wcag\d{3,}$/.test(tag)),
    count: rule.nodes.length,
    nodes: rule.nodes.slice(0, 6).map(node => ({
      target: node.target.join(' '),
      html: clip(node.html, 200),
      detail: clip(node.any?.[0]?.message ?? node.all?.[0]?.message ?? node.none?.[0]?.message, 200),
    })),
  }));
  return { violations: brief(result.violations), incomplete: brief(result.incomplete), passes: result.passes.length };
}

// --- Accessibility tree (CDP) ---

// The computed tree after ARIA and host-language rules: roles, names and
// states as the platform accessibility API would receive them.
export async function axTree(page) {
  const session = await page.context().newCDPSession(page);
  await session.send('Accessibility.enable');
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  return nodes.map(node => {
    const property = name => node.properties?.find(item => item.name === name)?.value?.value;
    return {
      id: node.nodeId,
      ignored: node.ignored || undefined,
      parent: node.parentId,
      role: node.role?.value,
      name: clip(node.name?.value, 100),
      level: property('level'),
      focusable: property('focusable') || undefined,
      expanded: property('expanded'),
      pressed: property('pressed'),
      checked: property('checked'),
      selected: property('selected'),
      disabled: property('disabled') || undefined,
      live: property('live'),
      hasPopup: property('hasPopup'),
    };
  });
}

const landmarkRoles = new Set(['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'search', 'region', 'form']);
const controlRoles = new Set(['button', 'link', 'textbox', 'combobox', 'checkbox', 'switch', 'menuitem',
  'menuitemcheckbox', 'menuitemradio', 'tab', 'option', 'radio', 'searchbox', 'slider', 'listbox']);

export function summarizeTree(all) {
  const nodes = all.filter(node => !node.ignored);
  const controls = nodes.filter(node => controlRoles.has(node.role));
  const state = node => Object.fromEntries(['expanded', 'pressed', 'checked', 'selected', 'hasPopup', 'disabled']
    .filter(key => node[key] !== undefined && node[key] !== 'false' || node[key] === false).map(key => [key, node[key]]));
  return {
    headings: nodes.filter(node => node.role === 'heading').map(node => ({ level: node.level, name: node.name })),
    landmarks: nodes.filter(node => landmarkRoles.has(node.role)).map(node => ({ role: node.role, name: node.name })),
    live: nodes.filter(node => node.live && node.live !== 'off' || ['log', 'status', 'alert'].includes(node.role))
      .map(node => ({ role: node.role, name: node.name, live: node.live })),
    dialogs: nodes.filter(node => ['dialog', 'alertdialog', 'menu', 'listbox'].includes(node.role))
      .map(node => ({ role: node.role, name: node.name })),
    controls: controls.length,
    unnamed: controls.filter(node => !node.name).map(node => ({ role: node.role, id: node.id })),
    named: controls.filter(node => node.name).map(node => ({ role: node.role, name: node.name, ...state(node) })),
  };
}

// Indented outline of the tree under the first node with `rootRole`, keeping
// only nodes that carry structure a screen-reader user navigates by.
export function outline(nodes, { rootRole = 'main', max = 160 } = {}) {
  const children = new Map();
  for (const node of nodes) children.set(node.parent, [...(children.get(node.parent) ?? []), node]);
  const skip = new Set(['generic', 'none', 'StaticText', 'InlineTextBox', 'paragraph', 'LineBreak', 'ListMarker',
    'emphasis', 'strong', 'LayoutTable', 'LayoutTableRow', 'LayoutTableCell', 'time', 'Section', 'image', 'presentation']);
  const lines = [];
  const visit = (node, depth) => {
    if (lines.length >= max) return;
    const keep = !node.ignored && (!skip.has(node.role) || Boolean(node.live));
    if (keep) {
      const flags = ['level', 'expanded', 'pressed', 'checked', 'selected', 'live', 'hasPopup', 'disabled']
        .filter(key => node[key] !== undefined).map(key => `${key}=${node[key]}`).join(' ');
      lines.push(`${'  '.repeat(depth)}${node.role}${node.name ? ` "${node.name.slice(0, 50)}"` : ''}${flags ? ` [${flags}]` : ''}`);
    }
    for (const child of children.get(node.id) ?? []) visit(child, keep ? depth + 1 : depth);
  };
  const root = nodes.find(node => node.role === rootRole && !node.ignored);
  if (root) visit(root, 0);
  return lines;
}

// --- Keyboard: real key events, then read where focus went and how it looks. ---

export async function focusState(page) {
  const dom = await page.evaluate(() => {
    const element = document.activeElement;
    if (!element || element === document.body) return { tag: 'body' };
    const style = getComputedStyle(element);
    const box = element.getBoundingClientRect();
    // A ring drawn on a wrapper via :focus-within still counts as visible.
    const ringed = [];
    for (let node = element.parentElement, depth = 0; node && depth < 3; node = node.parentElement, depth++) {
      const wrapper = getComputedStyle(node);
      if (node.matches(':focus-within') && (wrapper.outlineStyle !== 'none' && parseFloat(wrapper.outlineWidth) > 0)) {
        ringed.push(`${node.tagName.toLowerCase()} outline ${wrapper.outlineWidth} ${wrapper.outlineColor}`);
      }
    }
    return {
      tag: element.tagName.toLowerCase(),
      id: element.id || undefined,
      roleAttr: element.getAttribute('role') || undefined,
      ariaLabel: element.getAttribute('aria-label') || undefined,
      ariaHidden: element.closest('[aria-hidden="true"]') ? true : undefined,
      text: (element.innerText ?? '').replace(/\s+/g, ' ').trim().slice(0, 60) || undefined,
      outline: style.outlineStyle === 'none' ? 'none' : `${style.outlineStyle} ${style.outlineWidth} ${style.outlineColor}`,
      // Tailwind leaves fully transparent placeholder shadows; those draw nothing.
      boxShadow: style.boxShadow.split(/,(?![^(]*\))/).filter(part => part.trim() !== 'none' &&
        !/rgba\(\d+, \d+, \d+, 0\)/.test(part) && !/ 0px 0px 0px 0px/.test(part)).join(',').trim().slice(0, 90) || undefined,
      wrapperRing: ringed[0],
      inViewport: box.bottom > 0 && box.right > 0 && box.top < innerHeight && box.left < innerWidth && box.width > 0,
      size: `${Math.round(box.width)}x${Math.round(box.height)}`,
    };
  });
  if (dom.tag === 'body') return dom;
  dom.indicator = dom.outline !== 'none' && !/ 0px /.test(dom.outline) || Boolean(dom.boxShadow) || Boolean(dom.wrapperRing);
  return dom;
}

// Name and role of the focused element as the accessibility tree computes them.
export async function focusedAx(page) {
  const session = await page.context().newCDPSession(page);
  try {
    const { result } = await session.send('Runtime.evaluate', { expression: 'document.activeElement' });
    if (!result.objectId) return {};
    const { nodes } = await session.send('Accessibility.getPartialAXTree', { objectId: result.objectId, fetchRelatives: false });
    const node = nodes[0];
    return { axRole: node?.ignored ? 'IGNORED' : node?.role?.value, axName: clip(node?.name?.value, 80) };
  } catch {
    return {};
  } finally {
    await session.detach();
  }
}

export async function press(page, key) {
  if (key === 'Shift+Tab') {
    await page.keyboard.down('Shift');
    await page.keyboard.press('Tab');
    await page.keyboard.up('Shift');
  } else {
    await page.keyboard.press(key);
  }
  await page.waitForTimeout(140);
}

// Walk with Tab (or Shift+Tab) until `until(step)` is true or `max` presses.
export async function tabWalk(page, { max = 60, key = 'Tab', until = () => false } = {}) {
  const trail = [];
  for (let index = 0; index < max; index++) {
    await press(page, key);
    const step = { ...(await focusState(page)), ...(await focusedAx(page)) };
    trail.push(step);
    if (until(step)) return { trail, reached: true };
  }
  return { trail, reached: false };
}

// One full lap of the tab order, rotated to start at the top of the document.
// Headless Chromium parks focus on <body> when Tab leaves the last element.
export async function tabCycle(page, { max = 160 } = {}) {
  const identity = step => `${step.tag}|${step.id}|${step.axName}|${step.axRole}`;
  const trail = [];
  const stuck = [];
  for (let index = 0; index < max; index++) {
    await press(page, 'Tab');
    let step = { ...(await focusState(page)), ...(await focusedAx(page)) };
    // Tab that does not move focus: a control that consumes Tab (an editor).
    // Count it, then try the conventional exits and record which one works.
    if (trail.length && step.tag !== 'body' && identity(step) === identity(trail.at(-1)) && step.size !== undefined) {
      const same = await page.evaluate(() => document.activeElement === window.__lastFocused);
      if (same) {
        const record = { name: step.axName, role: step.axRole, tabConsumed: true, exit: null,
          describedBy: await page.evaluate(() => document.activeElement.getAttribute('aria-describedby')),
          editable: await page.evaluate(() => document.activeElement.isContentEditable) };
        for (const exit of [['Escape', 'Tab'], ['Shift+Tab'], ['Control+m', 'Tab']]) {
          for (const key of exit) await press(page, key);
          if (await page.evaluate(() => document.activeElement !== window.__lastFocused)) { record.exit = exit.join(' then '); break; }
        }
        stuck.push(record);
        if (!record.exit) return { trail, closed: false, trapped: true, stuck };
        step = { ...(await focusState(page)), ...(await focusedAx(page)) };
        if (record.exit === 'Shift+Tab') return { trail, closed: false, trapped: false, stuck, note: 'left the editor backwards only; forward lap abandoned' };
      }
    }
    await page.evaluate(() => { window.__lastFocused = document.activeElement; });
    if (trail.length > 1 && identity(step) === identity(trail[0])) {
      const boundary = trail.findIndex(item => item.tag === 'body');
      const ordered = boundary < 0 ? trail : [...trail.slice(boundary + 1), ...trail.slice(0, boundary)];
      return { trail: ordered, closed: true, leavesDocument: boundary >= 0, stuck };
    }
    trail.push(step);
  }
  return { trail, closed: false, stuck };
}

export const briefStep = step => ({ name: step.axName, role: step.axRole, id: step.id?.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, '<uuid>'), indicator: step.indicator,
  outline: step.outline, boxShadow: step.boxShadow, wrapperRing: step.wrapperRing, ariaHidden: step.ariaHidden,
  inViewport: step.inViewport, size: step.size });

export function trailSummary(trail) {
  const real = trail.filter(step => step.tag !== 'body');
  return {
    stops: real.length,
    bodyStops: trail.length - real.length,
    withoutIndicator: real.filter(step => !step.indicator).map(step => step.axName || step.ariaLabel || step.id || step.text || step.tag),
    unnamed: real.filter(step => !step.axName).map(step => `${step.tag}${step.id ? `#${step.id}` : ''} (${step.axRole})`),
    ariaHiddenFocus: real.filter(step => step.ariaHidden || step.axRole === 'IGNORED').map(step => step.ariaLabel || step.id || step.text || step.tag),
    offscreen: real.filter(step => !step.inViewport).map(step => step.axName || step.id || step.tag),
  };
}

// --- Live regions: a log of what changed inside every announcing container. ---

// Installed before the page's own scripts. It records structure and sizes,
// never text beyond a short prefix of synthetic content.
// Read only textContent and node data here: innerText forces layout inside the
// mutation callback, and doing that during start-up left the composer unable
// to take typing (observed 2026-12-17). The instrument must not move the page.
export const liveLogInit = () => {
  const selector = '[aria-live], [role="log"], [role="status"], [role="alert"], #svelte-announcer';
  const describe = region => ({
    tag: region.tagName.toLowerCase(),
    id: region.id || undefined,
    role: region.getAttribute('role') || undefined,
    live: region.getAttribute('aria-live') || undefined,
    atomic: region.getAttribute('aria-atomic') || undefined,
    relevant: region.getAttribute('aria-relevant') || undefined,
    busy: region.getAttribute('aria-busy') || undefined,
  });
  // The one definition of "text" used for both what was added and what is
  // there at the end: DOM textContent, minus stylesheet and script source.
  const rendered = node => {
    if (node.nodeType === 3) return node.parentElement?.closest('style, script') ? '' : node.data;
    if (node.nodeType !== 1 || node.matches('style, script')) return '';
    let text = node.textContent;
    for (const hidden of node.querySelectorAll('style, script')) text = text.replace(hidden.textContent, '');
    return text;
  };
  window.__live = { events: [], regions: new Map(), started: performance.now(), rendered };
  const key = region => {
    if (!window.__live.regions.has(region)) window.__live.regions.set(region, window.__live.regions.size);
    return window.__live.regions.get(region);
  };
  const observer = new MutationObserver(records => {
    for (const record of records) {
      const host = record.target.nodeType === 1 ? record.target : record.target.parentElement;
      const added = [...record.addedNodes];
      // A region that is itself inserted with content: assistive technology
      // generally does not announce it, but record it as a distinct case.
      for (const node of added) {
        if (node.nodeType !== 1) continue;
        for (const region of [node.matches?.(selector) ? node : null, ...node.querySelectorAll?.(selector) ?? []]) {
          if (region) window.__live.events.push({ t: Math.round(performance.now()), region: key(region), kind: 'region-inserted', ...describe(region), text: [...region.childNodes].filter(child => child.nodeType === 3).map(child => child.data).join(' ').trim().slice(0, 80) });
        }
      }
      const region = host?.closest?.(selector);
      if (!region) continue;
      const rendered = window.__live.rendered;
      const text = record.type === 'characterData' ? rendered(record.target) : added.map(rendered).join(' ');
      window.__live.events.push({
        t: Math.round(performance.now()),
        region: key(region),
        kind: record.type === 'characterData' ? 'text' : added.length ? 'addition' : record.removedNodes.length ? 'removal' : record.type,
        attr: record.attributeName || undefined,
        chars: text?.length ?? 0,
        text: (text ?? '').trim().slice(0, 60),
        ...describe(region),
      });
    }
  });
  const start = () => observer.observe(document.documentElement, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['aria-busy', 'aria-live'],
  });
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start);
};

// Final text of the live regions matching `selector`, measured the same way
// as the additions (textContent without style or script), so the two compare.
export async function liveRegionText(page, selector) {
  return page.evaluate(target => [...document.querySelectorAll(target)].map(region => window.__live.rendered(region).length), selector);
}

export async function liveLog(page, sinceMs = 0) {
  return page.evaluate(since => window.__live.events.filter(event => event.t >= since), sinceMs);
}

// Collapse the event log into what each region did. What the counts are:
//   additions      mutation records that added nodes (records, not nodes)
//   textAdditions  those whose added text has nonzero length, whitespace
//                  included; not a count of words
//   addedChars     that text's length, summed; text already inside a region
//                  when the region itself was inserted is not counted
//   textChanges    edits to existing text nodes
//   removals       mutation records that only removed nodes
export function liveSummary(events) {
  const regions = new Map();
  for (const event of events) {
    const id = `${event.region}:${event.tag}${event.id ? `#${event.id}` : ''}[role=${event.role ?? '-'} live=${event.live ?? '-'} atomic=${event.atomic ?? '-'} relevant=${event.relevant ?? '-'}]`;
    const entry = regions.get(id) ?? { region: id, additions: 0, textAdditions: 0, addedChars: 0, textChanges: 0, removals: 0, inserted: 0, busyChanges: 0, firstMs: event.t, lastMs: event.t, samples: [] };
    if (event.kind === 'addition') { entry.additions++; if (event.chars > 0) { entry.textAdditions++; entry.addedChars += event.chars; } }
    else if (event.kind === 'text') entry.textChanges++;
    else if (event.kind === 'removal') entry.removals++;
    else if (event.kind === 'region-inserted') entry.inserted++;
    else if (event.attr === 'aria-busy') entry.busyChanges++;
    entry.lastMs = event.t;
    if (event.text && entry.samples.length < 8 && !entry.samples.includes(event.text)) entry.samples.push(event.text);
    regions.set(id, entry);
  }
  return [...regions.values()].map(entry => ({ ...entry, spanMs: entry.lastMs - entry.firstMs }));
}

// --- Layout ---

export async function reflow(page) {
  return page.evaluate(() => {
    const root = document.scrollingElement;
    const wide = [];
    for (const element of document.querySelectorAll('body *')) {
      const box = element.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      const style = getComputedStyle(element);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      if (box.right > innerWidth + 1 || box.left < -1) {
        // Content parked off-canvas on purpose (a closed drawer) is not a reflow failure.
        if (box.left >= innerWidth || box.right <= 0) continue;
        // Inside its own horizontal scroller the content is reachable, not lost.
        let scroller = null;
        for (let node = element.parentElement; node && !scroller; node = node.parentElement) {
          if (/auto|scroll/.test(getComputedStyle(node).overflowX) && node.scrollWidth > node.clientWidth) scroller = node;
        }
        wide.push(`${element.tagName.toLowerCase()}${element.id ? `#${element.id}` : ''}.${String(element.className).slice(0, 30)} ${Math.round(box.left)}..${Math.round(box.right)} ${scroller ? `(inside scroller ${scroller.tagName.toLowerCase()}.${String(scroller.className).slice(0, 20)})` : '(no scroller)'} "${element.textContent.trim().slice(0, 24)}"`);
      }
    }
    return {
      viewport: `${innerWidth}x${innerHeight}`,
      devicePixelRatio,
      pageScrollsHorizontally: root.scrollWidth > root.clientWidth + 1,
      scrollWidth: root.scrollWidth,
      clippedOrOverflowing: wide.slice(0, 12),
      overflowCount: wide.length,
    };
  });
}

export async function motion(page) {
  return page.evaluate(() => {
    const seconds = value => Math.max(...value.split(',').map(part => parseFloat(part) * (part.includes('ms') ? 0.001 : 1)));
    const animations = new Map();
    let transitions = 0;
    for (const element of document.querySelectorAll('body *')) {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      // Only what a sighted user could see moving.
      if (!box.width || !box.height || style.visibility === 'hidden' || Number(style.opacity) === 0 ||
          box.bottom < 0 || box.top > innerHeight || box.right < 0 || box.left > innerWidth) continue;
      // Painted at its own centre? Otherwise it is clipped or covered (for
      // example inside the collapsed sidebar) and nobody sees it move.
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      if (!top || !(element.contains(top) || top.contains(element))) continue;
      if (seconds(style.transitionDuration) > 0.01) transitions++;
      if (style.animationName !== 'none' && seconds(style.animationDuration) > 0.01) {
        const owner = element.closest('[aria-label], [role], button, a');
        const key = `${style.animationName} ${style.animationDuration} x${style.animationIterationCount} on ${element.tagName.toLowerCase()} ${Math.round(box.width)}x${Math.round(box.height)} in ${owner ? `${owner.tagName.toLowerCase()}[${owner.getAttribute('aria-label') ?? owner.getAttribute('role') ?? ''}]` : 'no labelled ancestor'}`;
        animations.set(key, (animations.get(key) ?? 0) + 1);
      }
    }
    let reduceRules = 0;
    for (const sheet of document.styleSheets) {
      try {
        for (const rule of sheet.cssRules) if (rule.media?.mediaText?.includes('prefers-reduced-motion')) reduceRules++;
      } catch { /* cross-origin sheet */ }
    }
    return {
      prefersReduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
      visibleElementsWithTransition: transitions,
      visibleAnimations: Object.fromEntries(animations),
      reducedMotionMediaRules: reduceRules,
    };
  });
}
