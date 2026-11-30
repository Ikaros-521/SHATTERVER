// 提取 bundle 中的中日韩字符串字面量中，过审基线源码里没有的新增项。
// 用法：node cjk-diff.mjs <bundle.js> <base-all.txt> <out.txt>
//
// The bundle is minified with esbuild, which keeps string literals in all three quote styles —
// and the i18n dictionaries use backticks, so a double-quote-only regex missed almost everything
// (it under-reported by ~99% before 2026-11-30). Tokenise '...', "..." and `...` properly instead.
import fs from 'node:fs';

const [bundlePath, basePath, outPath] = process.argv.slice(2);
const bundle = fs.readFileSync(bundlePath, 'utf8');
const base = fs.readFileSync(basePath, 'utf8');

const CJK = /[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af]/;

/** Every string literal in the bundle, in all three quote styles, ${} expressions skipped. */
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
          // Template expression: skip to its matching brace; its text is not literal copy.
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
      if (closed && CJK.test(value)) out.push(value);
      i = j;
    } else {
      i += 1;
    }
  }
  return out;
}

const strs = new Set(literals(bundle));
const novel = [...strs].filter((s) => !base.includes(s.slice(0, 10)));
fs.writeFileSync(outPath, novel.join('\n'), 'utf8');
console.log('CJK literals:', strs.size, '| new since pass:', novel.length);
