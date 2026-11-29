// 提取 bundle 中的中日韩字符串字面量中，过审基线源码里没有的新增项。
// 用法：node cjk-diff.mjs <bundle.js> <base-all.txt> <out.txt>
import fs from 'node:fs';

const [bundlePath, basePath, outPath] = process.argv.slice(2);
const bundle = fs.readFileSync(bundlePath, 'utf8');
const base = fs.readFileSync(basePath, 'utf8');

const strs = new Set();
const re = /"((?:[^"\\]|\\.)*[\u4e00-\u9fa5\u3040-\u30ff\uac00-\ud7af](?:[^"\\]|\\.)*)"/g;
for (const m of bundle.matchAll(re)) strs.add(m[1]);

const novel = [...strs].filter((s) => !base.includes(s.slice(0, 10)));
fs.writeFileSync(outPath, novel.join('\n'), 'utf8');
console.log('CJK literals:', strs.size, '| new since pass:', novel.length);
