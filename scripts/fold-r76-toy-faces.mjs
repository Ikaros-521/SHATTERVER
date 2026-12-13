// Round-76 Toy gates — PERSISTENCE-GRADE (run from the repo root BEFORE any build:toy of a
// tree that carries the fun-audit batches S4/A1/第四批/第五批).
//
// Why: the round-76 review convicted-suspect (single rejection, unproven) five new copy faces
// that shipped in index-Dwxp_ELJ.js. The folded package index-Ddt5lOj0.js — literal set ≡ the
// round-75 pass (C5HMxaNW, diff A-only 0 / B-only 0) — passed. These gates must ride every
// batch commit that touches the faces, until each face passes review individually (backfill
// ladder: 图鉴规则 → 钉选 → 教程页3 → 页06).
//
// What it does (all __TOY__ conditionals — esbuild define kills the dead branch; web + vitest
// keep the full text):
//   ① i18n ×4 tutorial page-03 (护盾与受损): html becomes `__TOY__ ? OLD : NEW`
//      (OLD = the d122cdb proven text, fetched from git)
//   ② i18n ×4 tutorial page-06 (进阶机制速览): entry wrapped in `...(__TOY__ ? [] : [entry])`
//   ③ i18n ×4 准备就绪 eyebrow: `__TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07'` (06 is proven)
//   ④ i18n ×4 codex rule{Riposte,Pins,Mechanisms,Companions,Swarm}{,''Body} + draft.pin:
//      values become `__TOY__ ? '' : value`
//   ⑤ ui.ts: the five new codex rules <h3>/<p> pairs and the draft pinCorner call are
//      wrapped in `...(__TOY__ ? [] : [...])` (no empty rows / no ghost button in Toy)
//   ⑥ chain-upgrade describe (b7dfed4's 60%-decay rewrite): defs.ts (zh) + i18n en/ja/ko
//      become `describe: __TOY__ ? () => OLD : () => NEW` (OLD = the d122cdb proven text)
//
// Idempotent: operations already applied (marked by __TOY__ conditionals) are skipped.
// Loud-fail: if an anchor moved (copy re-edited upstream), it throws instead of guessing —
// re-derive the anchor by hand, do NOT loosen the match.
// CRLF-safe.
import fs from 'node:fs';
import { execSync } from 'node:child_process';

const CR = String.fromCharCode(13);
const NL = String.fromCharCode(10);
const PROVEN = 'd122cdb'; // commit whose tutorial page-03 text passed rounds 73-76

function load(path) {
  const raw = fs.readFileSync(path, 'utf8');
  return { path, crlf: raw.includes(CR + NL), t: raw.split(CR + NL).join(NL) };
}
function save(st, t) {
  fs.writeFileSync(st.path, st.crlf ? t.split(NL).join(CR + NL) : t, 'utf8');
}
function once(t, needle, what) {
  const c = t.split(needle).length - 1;
  if (c !== 1) throw new Error(`${what}: count = ${c}, expected 1`);
}

// ---------- ⑤ ui.ts (do this first; anchors are line-stable) ----------
{
  const st = load('src/ui/ui.ts');
  let t = st.t;
  const RULE_LINES = [
    "        el('h3', { text: t('codex.ruleRiposte') }),",
    "        el('p', { html: t('codex.ruleRiposteBody') }),",
    "        el('h3', { text: t('codex.rulePins') }),",
    "        el('p', { html: t('codex.rulePinsBody') }),",
    "        el('h3', { text: t('codex.ruleMechanisms') }),",
    "        el('p', { html: t('codex.ruleMechanismsBody') }),",
    "        el('h3', { text: t('codex.ruleCompanions') }),",
    "        el('p', { html: t('codex.ruleCompanionsBody') }),",
    "        el('h3', { text: t('codex.ruleSwarm') }),",
    "        el('p', { html: t('codex.ruleSwarmBody') }),",
  ].join(NL);
  if (t.includes(`...(__TOY__ ? [] : [${NL}          el('h3', { text: t('codex.ruleRiposte') }),`)) {
    console.log('ui.ts: rules block already gated');
  } else {
    once(t, RULE_LINES, 'ui.ts rules block');
    const folded = [
      '        ...(__TOY__ ? [] : [',
      ...RULE_LINES.split(NL).map((l) => '  ' + l),
      '        ]),',
    ].join(NL);
    t = t.split(RULE_LINES).join(folded);
    console.log('ui.ts: rules block gated');
  }
  const PIN_CALL = ', this.pinCorner(def, session),';
  if (t.includes(', ...(__TOY__ ? [] : [this.pinCorner(def, session)]),')) {
    console.log('ui.ts: pin corner already gated');
  } else {
    once(t, PIN_CALL, 'ui.ts pinCorner call');
    t = t.split(PIN_CALL).join(', ...(__TOY__ ? [] : [this.pinCorner(def, session)]),');
    console.log('ui.ts: pin corner gated');
  }
  save(st, t);
}

// ---------- ①-④ i18n ×4 ----------
const RULE_KEYS = [
  'ruleRiposte',
  'ruleRiposteBody',
  'rulePins',
  'rulePinsBody',
  'ruleMechanisms',
  'ruleMechanismsBody',
  'ruleCompanions',
  'ruleCompanionsBody',
  'ruleSwarm',
  'ruleSwarmBody',
];

function slideHtmlSpan(src, eyebrow) {
  const at = src.indexOf(`eyebrow: '${eyebrow}'`);
  if (at < 0) throw new Error(`${eyebrow} not found`);
  const open = src.indexOf('`', at);
  const close = src.indexOf('`,', open); // index of the CLOSING backtick
  if (open < 0 || close < 0) throw new Error(`${eyebrow} html template not found`);
  return { open, close: close + 1 }; // [open, close) = the full `...` literal (comma excluded)
}

for (const loc of ['zh', 'en', 'ja', 'ko']) {
  const st = load(`src/i18n/${loc}.ts`);
  let t = st.t;

  // ① page-03: wrap NEW template with `__TOY__ ? OLD : NEW`
  {
    const span = slideHtmlSpan(t, 'TUTORIAL · 03');
    const cur = t.slice(span.open, span.close); // the full `NEW` template literal
    // idempotency: __TOY__ sits between the html: key and the opening backtick
    const keyAt = t.lastIndexOf('html:', span.open);
    if (keyAt >= 0 && t.slice(keyAt, span.open).includes('__TOY__')) {
      console.log(`${loc}: page-03 already gated`);
    } else {
      const head = execSync(`git show ${PROVEN}:src/i18n/${loc}.ts`, { encoding: 'utf8', maxBuffer: 1e7 })
        .split(CR + NL)
        .join(NL);
      const bas = slideHtmlSpan(head, 'TUTORIAL · 03');
      const old = head.slice(bas.open, bas.close); // the full `OLD` template literal
      t = t.slice(0, span.open) + '__TOY__ ? ' + old + ' : ' + cur + t.slice(span.close);
      console.log(`${loc}: page-03 gated (old ${old.length} / new ${cur.length})`);
    }
  }

  // ② page-06: wrap the whole entry in a conditional spread
  if (t.includes(`...(__TOY__ ? [] : [{${NL}          eyebrow: 'TUTORIAL · 06'`)) {
    console.log(`${loc}: page-06 already gated`);
  } else {
    const at6 = t.indexOf(`eyebrow: 'TUTORIAL · 06'`);
    if (at6 < 0) throw new Error(`${loc}: TUTORIAL · 06 not found`);
    const entryStart = t.lastIndexOf('{', at6);
    const htmlOpen = t.indexOf('`', at6);
    const htmlClose = t.indexOf('`,', htmlOpen);
    const entryEnd = t.indexOf('},', htmlClose) + 2;
    const entry = t.slice(entryStart, entryEnd);
    t =
      t.slice(0, entryStart) +
      '...(__TOY__ ? [] : [' +
      entry +
      ']),' + // keep the array separator OUTSIDE the spread
      t.slice(entryEnd);
    console.log(`${loc}: page-06 gated`);
  }

  // ③ 准备就绪 eyebrow
  const E07 = `eyebrow: 'TUTORIAL · 07'`;
  if (t.includes(`eyebrow: __TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07'`)) {
    console.log(`${loc}: eyebrow already gated`);
  } else {
    once(t, E07, `${loc} TUTORIAL · 07`);
    t = t.split(E07).join(`eyebrow: __TOY__ ? 'TUTORIAL · 06' : 'TUTORIAL · 07'`);
    console.log(`${loc}: eyebrow gated`);
  }

  // ④ codex rule keys + draft pin label
  for (const key of [...RULE_KEYS, 'pin']) {
    if (new RegExp(`\\b${key}:\\s*__TOY__`).test(t)) {
      continue; // already gated
    }
    const re = new RegExp(`(\\b${key}:\\s*)'([^']+)'`);
    const m = t.match(re);
    if (!m) throw new Error(`${loc}: key ${key} not found`);
    t = t.replace(re, `$1__TOY__ ? '' : '$2'`);
  }
  console.log(`${loc}: codex rule keys + pin label gated`);

  save(st, t);
}

// ---------- ⑥ chain describe dual (defs.ts zh + i18n en/ja/ko) ----------
// Distinctive anchors: NEW text mentions the per-hop decay; OLD text says no decay.
const CHAIN_FILES = [
  { path: 'src/game/upgrades/defs.ts', newKw: '衰减', oldKw: '不衰减' },
  { path: 'src/i18n/en.ts', newKw: 'each hop landing', oldKw: 'at full damage' },
  { path: 'src/i18n/ja.ts', newKw: '減衰', oldKw: '減衰しない' },
  { path: 'src/i18n/ko.ts', newKw: '감쇠', oldKw: '감쇠하지 않' },
];

for (const { path, newKw, oldKw } of CHAIN_FILES) {
  const st = load(path);
  let t = st.t;

  // locate the describe containing the NEW wording
  const at = t.indexOf(newKw);
  if (at < 0) {
    console.log(`${path}: chain NEW wording not found — skipped (already gated or reverted?)`);
    if (t.includes(oldKw)) console.log(`${path}: chain shows OLD wording (ok for Toy, NOT gated)`);
    continue;
  }
  const descStart = t.lastIndexOf('describe:', at);
  if (descStart < 0) throw new Error(`${path}: describe keyword not found before ${newKw}`);
  if (t.slice(descStart, at).includes('__TOY__')) {
    console.log(`${path}: chain already gated`);
    continue;
  }
  const open = t.indexOf('`', descStart); // template opener (search from the describe key!)
  const closeB = t.indexOf('`', open + 1);
  if (open < 0 || closeB < 0) throw new Error(`${path}: chain template bounds not found`);
  const spanEnd = closeB + 1; // one past the closing backtick

  const head = execSync(`git show ${PROVEN}:${path}`, { encoding: 'utf8', maxBuffer: 1e7 })
    .split(CR + NL)
    .join(NL);
  const oldAt = head.indexOf(oldKw);
  if (oldAt < 0) throw new Error(`${path}: OLD wording not found in ${PROVEN}`);
  const oldDescStart = head.lastIndexOf('describe:', oldAt);
  const oldOpen = head.indexOf('`', oldDescStart); // opener from the describe key, same fix
  const oldCloseB = head.indexOf('`', oldOpen + 1);
  const oldFn = head.slice(oldDescStart, oldCloseB + 1); // `describe: () => \`OLD\``
  const newFn = t.slice(descStart, spanEnd); // `describe: () => \`NEW\``

  t = t.slice(0, descStart) + `describe: __TOY__ ? ` + oldFn.slice('describe: '.length) + ` : ` + newFn.slice('describe: '.length) + t.slice(spanEnd);
  save(st, t);
  console.log(`${path}: chain describe gated (old ${oldFn.length} / new ${newFn.length})`);
}
console.log('done');
