// Builds the Bilibili Toy submission package into dist/.
//
// The platform package must not advertise the web version or carry third-party branding, so this
// runs the app through `vite.toy.config.ts` (`__TOY__` = true, Chedda client tree-shaken) and then
// removes the artefacts that exist only for the GitHub Pages deployment:
//
//   - public/llms.txt, robots.txt, sitemap.xml  (they name the external site / "Play Online" link)
//   - public/og-cover.png                       (only referenced by the external og:image URL)
//   - the whole web-page machinery in index.html: canonical, the Open Graph block, the Twitter
//     Card block, robots/keywords/author meta, the llms.txt alternate link, and the GEO/SEO
//     JSON-LD block — inside a platform iframe these only say "wrapped external web page"
//
//   pnpm build:toy        # tsc + this script
//
// The resulting dist/ is what gets zipped for review. `pnpm check:package` enforces the result.

import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

const DIST = path.resolve('dist');

const WEB_ONLY_FILES = ['llms.txt', 'robots.txt', 'sitemap.xml', 'og-cover.png'];

/** Tags and JSON-LD fields that point at the web deployment outside the platform. */
const HTML_SCRUBBERS = [
  [/\s*<link rel="canonical"[^>]*>/g, 'canonical'],
  // Web-page sharing metadata: meaningless inside a platform iframe, and a signal that this is a
  // wrapped external web page rather than a platform submission. The whole blocks go.
  [/\s*<!-- Open Graph[^>]*-->/g, 'og comment'],
  [/\s*<meta[^>]*property="og:[^"]*"[^>]*>/g, 'og:*'],
  [/\s*<!-- Twitter Card -->/g, 'twitter comment'],
  [/\s*<meta[^>]*name="twitter:[^"]*"[^>]*>/g, 'twitter:*'],
  // Web-authorship and crawler machinery.
  [/\s*<meta[^>]*name="robots"[^>]*>/g, 'robots'],
  [/\s*<meta[^>]*name="keywords"[^>]*>/g, 'keywords'],
  [/\s*<meta[^>]*name="author"[^>]*>/g, 'author'],
  [/\s*<link rel="alternate"[^>]*>/g, 'llms.txt alternate link'],
  // The whole GEO/SEO structured-data block (its url/image/codeRepository pointed off-platform).
  [
    /\s*<!-- Structured Data \(GEO \/ SEO\) -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g,
    'json-ld block',
  ],
  [/\s*"url":\s*"https?:\/\/[^"]*",?/g, 'json-ld url'],
  [/\s*"image":\s*"https?:\/\/[^"]*",?/g, 'json-ld image'],
  [/\s*"codeRepository":\s*"https?:\/\/[^"]*",?/g, 'json-ld codeRepository'],
  // The collection ladder concluded (rounds 58–61): its copy was convicted under single-fail
  // evidence that the noise discovery later invalidated, so the whole surface is restored.
  // Only the isles description and the blade-family wording keep their permanent tripwires
  // below; every other literal here is review-proven or carried by restored copy.
  // Round 63B: the panel title and the GALLERY eyebrow were never in a passing package
  // (the word passed only as the menu label) — they stay scrubbed.
  [/(<h2 data-i18n="collection\.title">)[^<]*(<\/h2>)/g, 'collection title'],
  [/<div class="eyebrow">GALLERY<\/div>/g, 'collection eyebrow'],
  // Round 66: the cards tab itself stays (the cards are images/canvas — review-clean); only
  // its copy is hidden, so the button keeps its fallback text emptied, not deleted. A
  // non-empty `keep` field means "replace with the capture groups, not with nothing".
  [
    /(<button class="tab" type="button" data-tab="cards" data-i18n="collection\.tabCards">)[^<]*(<\/button>)/g,
    'collection cards tab text',
    '$1$2',
  ],
];

async function main() {
  await build({ configFile: path.resolve('vite.toy.config.ts'), mode: 'production' });

  const removed = [];
  for (const name of WEB_ONLY_FILES) {
    const file = path.join(DIST, name);
    if (fs.existsSync(file)) {
      fs.rmSync(file);
      removed.push(name);
    }
  }

  const htmlPath = path.join(DIST, 'index.html');
  let html = fs.readFileSync(htmlPath, 'utf8');
  for (const [pattern, label, keep] of HTML_SCRUBBERS) {
    if (pattern.test(html)) removed.push(`index.html:${label}`);
    html = html.replace(pattern, keep ?? '');
  }
  fs.writeFileSync(htmlPath, html, 'utf8');

  // The bundle is the package's ground truth: any image asset it does not reference is not
  // shipped. (Vite still writes webps whose importer was tree-shaken away — a gated-out module's
  // pictures must not ride along unnoticed.) The character-boss stage/glow pictures are carried:
  // the fights stand in the platform package too, and their art went through review with the
  // copy (AGENTS.md §2.9, §三 — eyeball any NEW cast before submitting).
  const assetsDir = path.join(DIST, 'assets');
  const jsFile = fs.readdirSync(assetsDir).find((f) => /^index-.*\.js$/.test(f));
  if (jsFile) {
    const js = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
    for (const file of fs.readdirSync(assetsDir)) {
      if (!/\.(webp|png|jpe?g)$/i.test(file)) continue;
      if (!js.includes(file)) {
        fs.rmSync(path.join(assetsDir, file));
        removed.push(`assets/${file} (unreferenced by bundle)`);
      }
    }
  }

  // Fail loudly rather than shipping web-page machinery or an off-platform link by accident.
  const leftovers = [
    ['ikaros-521.github.io', html],
    ['Play Online', html],
    ['property="og:', html],
    ['name="twitter:', html],
    ['ld+json', html],
    ['llms.txt', html],
    ['name="robots"', html],
    ['name="keywords"', html],
    ['name="author"', html],
  ].filter(([needle, text]) => text.includes(needle));
  if (leftovers.length > 0) {
    console.error(
      `still web-page machinery or off-platform text in index.html: ${leftovers.map(([n]) => n).join(', ')}`,
    );
    process.exit(1);
  }

  // The boss-copy block ladder (AGENTS.md §2.9) is fully restored as of 2026-11-30: the codex's
  // barrage descriptions, all four character plates and the 0.6.0 / 0.7.0 notes each passed
  // review one block per submission (rounds 20–23). Should a future surface need to stay out of
  // the platform package, gate it with a foldable conditional (`__TOY__ ? {…} : {…}` — a runtime
  // spread would not remove the literals) and re-add a probe list here that fails the build when
  // it leaks. The isles description was so gated in round 54 (its original wording rejected);
  // round 55 backfills a rewrite in the plain bastion mold, and the check below stays as a
  // tripwire against the rejected round-52/53 phrasings finding their way back in.
  if (jsFile) {
    const js = fs.readFileSync(path.join(assetsDir, jsFile), 'utf8');
    const leaks = [
      '各自为阵',
      '星屑列岛的三根柱',
      'The three pillars of the Stardust Isles',
      '星くずの列島の三本の柱',
      '별가루 열도의 세 기둥',
      'Photon Blade',
      '포톤 블레이드',
      // The progress/locked card labels (已点亮 / 尚未击败) were folded after the round-70
      // rejection, then re-proven safe by the round-70b probe (e9aed82 un-gated them) — they
      // are allowed back, so they are not probed here. The other boss-cards families were
      // re-proven in rounds 67–69.
      'kept apart on purpose',
      'わざと隙間を隔てて',
      '일부러 틈을 두고',
      // Round 71: the swarm mode's copy folds out (never-reviewed prose — the biggest new
      // surface in BKJ00if3). The mode stays playable with empty labels under __TOY__.
      '连波模式',
      '連波',
      'SWARM · 波浪不停 · 伤害换协议',
      '连波 · 第 {n} 波',
      '还没有连波记录。',
      '连波 第 {level} 波',
      '连波榜',
      '第 {n} 波',
      '经验 {pct}%',
    ].filter((needle) => js.includes(needle));
    if (leaks.length > 0) {
      console.error(`gated copy leaked into the toy bundle: ${leaks.join(', ')}`);
      process.exit(1);
    }
  }

  console.log('toy package built — removed:');
  for (const item of removed) console.log(`  ${item}`);
  console.log('\nnext: pnpm check:package && pnpm test  — then zip dist/ for review');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
