#!/usr/bin/env node
// Offline briefs and reports. Capture visits only the supplied page and its resources.
import fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { check, summarise, loadPlaywright } from './structure-check.mjs';

const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, data) => fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', { flag: 'wx' });
const sources = read(new URL('../references/sources.json', import.meta.url));
const usage = `deslop-studio brief "task" file.json
deslop-studio plan file.json
deslop-studio capture URL NEW_DIRECTORY [--focus] [--hover CSS] [--ready CSS] [--dark] [--locale en-US]
deslop-studio compare BEFORE_DIRECTORY AFTER_DIRECTORY NEW_REPORT.html`;

export function plan(b) {
  const filled = (x) => typeof x === 'string' && x.trim().length > 0;
  if (![b.task, b.constraint, b.success].every(filled) || !Array.isArray(b.references))
    throw Error('Supply task, constraint, success and a references array.');
  const lines = ['# ' + b.task, 'Preserve ' + b.constraint, 'Verify ' + b.success];
  for (const r of b.references) {
    if (![r.source, r.state, r.observed, r.adapt, r.reject, r.test].every(filled))
      throw Error('Each reference needs source, state, observed, adapt, reject and test.');
    lines.push(
      '## ' + r.state + ' · ' + r.source,
      'Observed — ' + r.observed,
      'Try — ' + r.adapt,
      'Leave out — ' + r.reject,
      'Check — ' + r.test,
    );
  }
  if (!b.references.length) lines.push('External reference coverage unknown. Use the product baseline.');
  for (const s of sources) lines.push('- ' + '[' + s.name + '](' + s.source + ') — ' + s.probe);
  return lines.join('\n\n');
}

// Runs in the page. Keep heuristic findings separate from the existing Floor.
export function inspect() {
  const findings = [],
    tokens = { type: {}, radius: {}, shadow: {} };
  const add = (rule, target, value) => findings.push({ rule, target, value });
  const root = document.documentElement;
  if (root.scrollWidth > root.clientWidth + 1) add('overflow', 'html', root.scrollWidth - root.clientWidth);
  const selector = (el) => {
    const parts = [];
    while (el && el !== document.body) {
      if (el.id) {
        parts.unshift('#' + CSS.escape(el.id));
        break;
      }
      parts.unshift(el.localName + ':nth-child(' + ([...el.parentElement.children].indexOf(el) + 1) + ')');
      el = el.parentElement;
    }
    return parts.join(' > ') || 'body';
  };
  for (const el of document.querySelectorAll('body,body *')) {
    const s = getComputedStyle(el),
      box = el.getBoundingClientRect();
    if (!box.width || !box.height || s.visibility !== 'visible') continue;
    const flag = (k, v) => add(k, selector(el), v);
    const count = (k, v) => (tokens[k][v] = (tokens[k][v] || 0) + 1);
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()))
      count('type', [s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight].join(' / '));
    if (s.borderRadius !== '0px') count('radius', s.borderRadius);
    if (s.boxShadow !== 'none') count('shadow', s.boxShadow);
    if (el.matches('img') && !el.hasAttribute('alt')) flag('missing-alt', 'Check purpose or mark decorative');
    if (el.matches('img') && el.complete && !el.naturalWidth) flag('broken-image', 'No decoded image');
    if (
      el.matches('button,a[href],input,select,textarea,[role=button]') &&
      !(
        el.innerText?.trim() ||
        el.labels?.length ||
        el.title ||
        el.getAttribute('aria-label')?.trim() ||
        el
          .getAttribute('aria-labelledby')
          ?.split(/\s+/)
          .some((id) => document.getElementById(id)?.textContent.trim()) ||
        el.querySelector('img[alt]:not([alt=""]),svg title') ||
        el.matches('input[type=submit],input[type=reset]')
      )
    )
      flag('name-review', 'Verify computed accessible name');
    if (el.tabIndex > 0) flag('tab-order', el.tabIndex);
    if (
      s.transitionProperty.split(/,\s*/).includes('all') &&
      s.transitionDuration.split(',').some((v) => parseFloat(v) > 0)
    )
      flag('transition-all', s.transitionDuration);
    if (
      matchMedia('(prefers-reduced-motion: reduce)').matches &&
      s.animationName !== 'none' &&
      s.animationDuration.split(',').some((v) => parseFloat(v) > 0)
    )
      flag('reduced-motion-review', s.animationName);
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth && ['hidden', 'clip'].includes(s.overflowX))
      flag('clipping-review', el.scrollWidth - el.clientWidth);
  }
  const nav = performance.getEntriesByType('navigation')[0];
  const resources = performance.getEntriesByType('resource');
  const timing = {
    loadMs: nav?.loadEventEnd || null,
    firstContentfulPaintMs: performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? null,
    observedResourceCount: resources.length,
    reportedTransferBytes: resources.reduce((n, r) => n + r.transferSize, 0),
    zeroOrUnavailableTransfers: resources.filter((r) => !r.transferSize).length,
  };
  return { findings, tokens, timing };
}

async function capture(url, dir, opts) {
  if (!['http:', 'https:', 'file:'].includes(new URL(url).protocol)) throw Error('Use a web or fixture URL');
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  fs.mkdirSync(dir);
  const browser = await (await loadPlaywright()).chromium.launch();
  const runs = [];
  try {
    for (const [id, width, height, touch, reduce] of [
      ['desktop', 1280, 800, false, false],
      ['phone', 390, 844, true, false],
      ['narrow-reduced', 320, 740, true, true],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: touch,
        isMobile: touch,
        reducedMotion: reduce ? 'reduce' : 'no-preference',
        colorScheme: opts.dark ? 'dark' : 'light',
        locale: opts.locale,
      });
      const response = await page.goto(url);
      if (response && !response.ok()) throw Error('HTTP ' + response.status());
      if (opts.ready) await page.locator(opts.ready).waitFor();
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const floor = await page.evaluate(check, { touch });
      const run = {
        id,
        width,
        height,
        touch,
        reduce,
        structure: summarise(floor, touch),
        ...(await page.evaluate(inspect)),
        images: [],
      };
      const shot = async (state) => {
        const file = id + '-' + state + '.png';
        await page.screenshot({ path: path.join(dir, file), fullPage: true });
        run.images.push(file);
      };
      await shot('rest');
      if (opts.hover && !touch) {
        const target = page.locator(opts.hover);
        const style = () =>
          target.evaluate((el) => {
            const s = getComputedStyle(el);
            return Object.fromEntries(
              [
                'color',
                'backgroundColor',
                'boxShadow',
                'transform',
                'transformOrigin',
                'transitionDuration',
                'transitionTimingFunction',
              ].map((k) => [k, s[k]]),
            );
          });
        const rest = await style();
        await target.hover({ timeout: 5000 }).catch((e) => {
          throw Error(
            'Hover target must be unique, stable and reachable. Inspect moving targets manually. ' +
              e.message,
          );
        });
        await page.waitForTimeout(350);
        run.hover = { rest, sampleAt350ms: await style() };
        await shot('hover');
      }
      if (opts.focus && !touch) {
        await page.mouse.move(0, 0);
        await page.keyboard.press('Tab');
        run.firstTab = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return null;
          const s = getComputedStyle(el),
            r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return {
            tag: el.localName,
            id: el.id,
            outline: s.outline,
            shadow: s.boxShadow,
            centerExposed: !!top && el.contains(top),
          };
        });
        await shot('first-tab');
      }
      runs.push(run);
      await page.close();
    }
    write(path.join(dir, 'evidence.json'), {
      schema: 2,
      origin: new URL(url).origin,
      captured: new Date().toISOString(),
      browser: browser.version(),
      options: opts,
      runs,
    });
  } finally {
    await browser.close();
  }
}

const esc = (x) =>
  String(x).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
export function compare(a, b) {
  if (
    a.schema !== 2 ||
    b.schema !== 2 ||
    JSON.stringify(a.options) !== JSON.stringify(b.options) ||
    !a.runs?.length ||
    a.runs.length !== b.runs?.length
  )
    throw Error('Incompatible capture settings');
  return a.runs.map((x, i) => {
    const y = b.runs[i];
    const profile = (r) => JSON.stringify([r.id, r.width, r.height, r.touch, r.reduce, r.images]);
    if (profile(x) !== profile(y)) throw Error('Unmatched viewport or state');
    const items = (r) => [
      ...r.structure.floor.map((k) => 'Floor ' + k + ' × ' + r.structure[k].count),
      ...r.findings.map((f) => f.rule + ' ' + f.target + ' ' + f.value),
    ];
    const left = items(x),
      right = items(y);
    return {
      id: x.id,
      appeared: right.filter((k) => !left.includes(k)),
      disappeared: left.filter((k) => !right.includes(k)),
      remaining: right.filter((k) => left.includes(k)),
      floor: y.structure.floor,
    };
  });
}
function board(before, after, out) {
  const dirs = [before, after],
    data = dirs.map((d) => read(path.join(d, 'evidence.json')));
  const changes = compare(...data);
  let html =
    '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Deslop UI comparison</title><style>body{max-width:1200px;margin:4vw auto;padding:16px;font:16px/1.55 system-ui;color:#202522}figure{margin:0;min-width:0}img{width:100%;border:1px solid #ddd}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}pre{white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:620px){section{grid-template-columns:1fr}}</style><h1>Deslop UI / Review</h1><p>Inspect changes in context. Counts and selectors can shift when content moves. Check task completion, focus, motion and optical alignment manually.</p>';
  html +=
    '<p>' +
    data.map((d) => esc([d.origin, d.captured, 'Chromium ' + d.browser].join(' / '))).join('<br>') +
    '</p>';
  changes.forEach((delta, i) => {
    html += '<h2>' + esc(delta.id) + '</h2><pre>' + esc(JSON.stringify(delta, null, 2)) + '</pre>';
    for (const file of data[0].runs[i].images) {
      if (!/^[a-z-]+\.png$/.test(file)) throw Error('Invalid image name');
      html +=
        '<section>' +
        dirs
          .map(
            (dir, j) =>
              '<figure><figcaption>' +
              ['Before', 'After'][j] +
              ' / ' +
              esc(file) +
              '</figcaption><img alt="' +
              ['Before', 'After'][j] +
              ' ' +
              esc(file) +
              '" src="data:image/png;base64,' +
              fs.readFileSync(path.join(dir, file)).toString('base64') +
              '"></figure>',
          )
          .join('') +
        '</section>';
    }
    html +=
      '<details><summary>Styles and measurements</summary><pre>' +
      esc(
        JSON.stringify(
          data.map((d) => d.runs[i]),
          null,
          2,
        ),
      ) +
      '</pre></details>';
  });
  fs.writeFileSync(out, html, { flag: 'wx' });
  if (changes.some((d) => d.floor.length)) process.exitCode = 2;
}
async function main() {
  const {
    values,
    positionals: [cmd, ...args],
  } = parseArgs({
    allowPositionals: true,
    options: {
      focus: { type: 'boolean', default: false },
      dark: { type: 'boolean', default: false },
      locale: { type: 'string', default: 'en-US' },
      hover: { type: 'string' },
      ready: { type: 'string' },
      help: { type: 'boolean' },
    },
  });
  if (values.help) return console.log(usage);
  if (cmd === 'brief' && args.length === 2)
    return write(args[1], {
      task: args[0],
      constraint: '',
      success: '',
      references: [{ source: '', state: '', observed: '', adapt: '', reject: '', test: '' }],
    });
  if (cmd === 'plan' && args.length === 1) return console.log(plan(read(args[0])));
  if (cmd === 'capture' && args.length === 2) return capture(...args, values);
  if (cmd === 'compare' && args.length === 3) return board(...args);
  throw Error(usage);
}
if (process.argv[1] && pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url)
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
