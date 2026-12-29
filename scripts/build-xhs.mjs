import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parse } from 'acorn';
import { zipSync, unzipSync } from 'fflate';
import { build } from 'vite';

const root = 'dist-xhs';
await build({ configFile: 'vite.xhs.config.ts', logLevel: 'warn' });

// Reuse the actual game DOM. Start from an allowlist for the head so no web metadata,
// inline scripts or public/ artifacts can leak into the offline tool.
const source = readFileSync('index.html', 'utf8');
const body = source
  .match(/<body\b[\s\S]*?(?=<script type="module" src="\/src\/main.ts">)/)?.[0]
  .replace(/<button\b[^>]*\bid="btn-shot"[^>]*>[\s\S]*?<\/button>/g, '');
assert(body?.includes('id="gl"') && body.includes('id="ui"'), 'Missing game shell');
const html = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>碎界 SHATTERVERSE</title>
  <link rel="stylesheet" href="./game.css">
  <script defer src="./game.js"></script>
</head>
${body.replace(/<!--[\s\S]*?-->/g, '')}
  <div id="xhs-boot" role="status">
    <div class="logo-cn" data-text="碎界">碎界</div>
    <div class="logo-en">SHATTERVERSE</div>
    <p class="logo-tag">越打越离谱的肉鸽打砖块</p>
  </div>
</body>
</html>`;
writeFileSync(root + '/index.html', html);

const files = {};
let size = 0;
function collect(dir) {
  for (const entry of readdirSync(root + '/' + dir, { withFileTypes: true })) {
    const name = dir + entry.name;
    assert(!entry.isSymbolicLink(), name);
    if (entry.isDirectory()) {
      collect(name + '/');
      continue;
    }
    assert(entry.isFile() && /^(index\.html|game\.(js|css)|assets\/[\w.-]+\.webp)$/.test(name), name);
    files[name] = readFileSync(root + '/' + name);
    size += files[name].length;
  }
}
collect('');
const js = files['game.js'].toString();
const css = files['game.css'].toString();
const mediaWrite = /\b(?:saveImageToPhotosAlbum|saveMediaToPhotosAlbum|saveVideoToPhotosAlbum|writeTempFile|btn-shot)\b/;
const blockedMedia = mediaWrite.exec(html + js);
assert(!blockedMedia, `MiniTool contains ${blockedMedia?.[0]} (JS-MEDIA-001)`);
parse(js, { ecmaVersion: 2017, sourceType: 'script' });
for (const method of ['getRankList', 'getMyRank', 'submitScore']) {
  assert(js.includes(method), 'Missing MiniTool method ' + method);
}
assert.equal(html.match(/<script\b/gi)?.length, 1);
assert.doesNotMatch(html, /<(?:base|iframe|object|form)\b|\s(?:on\w+\s*=|download\b)|target\s*=\s*["']_blank|javascript:/i);
assert.doesNotMatch(
  js,
  /\b(?:localStorage|sessionStorage|indexedDB|WebAssembly|XMLHttpRequest|WebSocket|execCommand|Bilibili|CheddaBoards)\b|\.(?:clipboard|download)\b|\b(?:eval|fetch|Function)\s*\(/,
);
assert.doesNotMatch(html + js + css, /https?:\/\/(?!www\.w3\.org\/)/i);
assert.doesNotMatch(
  js,
  /\b(?:SharedWorker|RTCPeerConnection|EventSource|DeviceMotionEvent|DeviceOrientationEvent|requestFullscreen|webkitRequestFullscreen|serviceWorker|watchPosition|getDisplayMedia|enumerateDevices)\b|\bnew\s+Worker\b|\bwindow\.(?:open|prompt)\s*\(/,
);
for (const sourceText of [html, css, js]) {
  for (const [, encoded] of sourceText.matchAll(/data:[^,\s"'`]*;base64,([\w+/=]+)/gi)) {
    assert(Buffer.byteLength(encoded, 'base64') <= 1024 ** 2, 'Inline resource exceeds 1 MiB');
  }
}
for (const [, ref] of html.matchAll(/\s(?:href|src)="([^"]+)"/gi)) {
  assert(ref.startsWith('./') && files[ref.slice(2)], ref);
}
for (const [, ref] of css.matchAll(/url\(\s*['"]?([^'")]+)/g)) {
  assert(ref.startsWith('data:') || files[ref.replace(/^\.\//, '')], ref);
}
const art = new Set(js.match(/assets\/[\w.-]+\.webp/g));
assert(art.size > 0);
for (const name of art) assert(files[name], name);
execFileSync(process.execPath, ['scripts/check-package.mjs', root], { stdio: 'inherit' });

const count = Object.keys(files).length;
assert(count <= 2000 && size <= 30 * 1024 ** 2, 'Too many files or unpacked size too large');
const zip = zipSync(files, { level: 6 });
assert(zip.length <= 10 * 1024 ** 2, 'ZIP exceeds 10 MiB');
const unpacked = unzipSync(zip);
for (const [name, bytes] of Object.entries(files)) assert(bytes.equals(unpacked[name]), name);
const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const output = `SHATTERVERSE-${version}-xhs.zip`;
writeFileSync(output, zip);
console.log(`${output} · ${count} files · ${zip.length} bytes ZIP · ${size} bytes extracted`);
