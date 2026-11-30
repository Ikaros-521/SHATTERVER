// 逐个字符串字面量比较两个 bundle：打印 A 里有、B 里没有的字符串（任何语种/任何引号）。
//
//   node scripts/string-diff.mjs <bundleA.js> <bundleB.js> [--latin]
//
// --latin 时包含纯 ASCII 字面量（默认只列含非 ASCII 的，避免 minified JSON 噪声）。
// 提审排查用：拿「被拒包」和「过审基线重建包」对打，差异集就是这次审核真正新看到的文案面。
import fs from 'node:fs';

const [aPath, bPath, ...flags] = process.argv.slice(2);
const latin = flags.includes('--latin');
const read = (p) => fs.readFileSync(p, 'utf8');

/** Every string literal in all three quote styles; ${} expressions are skipped. */
function literals(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      let j = i + 1;
      let value = '';
      let closed = false;
      while (j < src.length) {
        const c = src[j];
        if (c === '\\') {
          value += src[j + 1] ?? '';
          j += 2;
          continue;
        }
        if (c === ch) {
          closed = true;
          j += 1;
          break;
        }
        if (ch === '`' && c === '$' && src[j + 1] === '{') {
          let depth = 1;
          j += 2;
          while (j < src.length && depth > 0) {
            if (src[j] === '{') depth += 1;
            else if (src[j] === '}') depth -= 1;
            j += 1;
          }
          continue;
        }
        value += c;
        j += 1;
      }
      if (closed) out.push(value);
      i = j;
    } else {
      i += 1;
    }
  }
  return out;
}

/** True when the string carries at least one non-ASCII character (no control chars in the class). */
const hasNonAscii = (s) => {
  for (let i = 0; i < s.length; i++) {
    if (s.charCodeAt(i) > 0x7f) return true;
  }
  return false;
};

const keep = (s) => s.trim().length >= 2 && (latin || hasNonAscii(s));

const a = new Set(literals(read(aPath)).filter(keep));
const b = new Set(literals(read(bPath)).filter(keep));

const onlyA = [...a].filter((s) => !b.has(s));
const onlyB = [...b].filter((s) => !a.has(s));

console.log(`A-only: ${onlyA.length}   B-only: ${onlyB.length}   (A=${a.size}, B=${b.size})`);
console.log('\n=== A-only ===');
for (const s of onlyA) console.log(JSON.stringify(s));
console.log('\n=== B-only ===');
for (const s of onlyB) console.log(JSON.stringify(s));
